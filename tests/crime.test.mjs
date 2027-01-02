// The Crime section: looking for reports around a place, with made-up publishers. The real list of publishers is checked for its form.
/* global S */ // the map, put on the page by start()
import { readFileSync } from 'node:fs';
import { checks, serve, browser, context, open, together, phone, SLOW } from './lib.mjs';
import { all, layer, placed, question } from '../js/crime/ask.js';
import { armed, burning, groupOf } from '../js/crime/groups.js';
import { both, copied, fireName, highway, portugal, seattle } from '../js/crime/more.js';
import { covers, lateness, oldCopies, says } from '../js/crime/search.js';
import { SOURCES } from '../js/crime/sources.js';
import { WHY, block, gather, tally, tidy } from '../js/crime/tidy.js';
import { american, dated, moment, there } from '../js/crime/time.js';
import { WHOLE, plain, said, translated } from '../js/crime/words.js';
import { canberra, sweden } from '../js/crime/world.js';

const { check, done } = checks('crime'),
  DAY = 864e5;

/* ---- clocks elsewhere, whatever the clock of this computer says ---- */
const TZ = 'America/Chicago';
check('a time in winter is read on the clock there', moment('2026-12-22T13:05:00.000', TZ) === Date.UTC(2026, 11, 22, 19, 5));
check('and one in summer', moment('2026-07-01 00:30:00', TZ) === Date.UTC(2026, 6, 1, 5, 30));
check('an hour after the clocks went forward too', moment('2026-03-08T03:10:00', TZ) === Date.UTC(2026, 2, 8, 8, 10));
check('a date alone is midnight there', there(moment('2026-10-01', 'Europe/London'), 'Europe/London') === '2026-10-01T00:00:00');
check('what is not a time is not one', isNaN(moment('soon', TZ)) && isNaN(moment(null, TZ)));
check(
  'dates are as exact as the publisher is',
  [undefined, 'day', 'month'].map(only => dated({ when: Date.UTC(2026, 11, 22, 19, 5), only }, TZ)).join('|') ===
    '22 Dec 2026, 13:05|22 Dec 2026|December 2026',
);

/* ---- no exact addresses ---- */
for (const [from, to, exact] of [
  ['045XX N KENNETH AVE', '4500 block of N Kenneth Ave', false],
  ['0000X S HALSTED ST', '1 to 99 S Halsted St', false],
  ['2XXX AUBURN AVE, Mt. Auburn', '2000 to 2999 Auburn Ave, Mt. Auburn', false],
  ['1400 - 1499 block of U Street NW', '1400 block of U Street NW', false],
  ['4512 N Kenneth Ave Apt 3B', '4500 block of N Kenneth Ave', true],
  ['3322 I ST NE APT E302', '3300 block of I St NE', true],
  ['415 ELLINGSON RD; UNIT 410', '400 block of Ellingson Rd', true],
  ['STE 105-1118 OUTLET WAY SW', '1100 block of Outlet Way SW', true],
  ['UNIT BLOCK 5TH ST', 'Unit Block 5th St', false],
  ['Galleria Mall, 1234 Main St', 'Galleria Mall, 1200 block of Main St', true],
  ['104 AV / 109 ST', '104 Av / 109 St', false],
  ['6727 Rainier Ave S', '6700 block of Rainier Ave S', true],
  ['12 MAIN ST', '1 to 99 Main St', true],
  ['7 Main St', '1 to 99 Main St', true],
  ['2400 BLOCK 5TH AVE', '2400 block of 5th Ave', false],
  ['1100 BLOCK OF PINE ST NW', '1100 block of Pine St NW', false],
  ['7th Ave / Cherry St', '7th Ave / Cherry St', false],
  ['15TH AVE / E PINE ST', '15th Ave / E Pine St', false],
  ['On or near High Street', 'On or near High Street', false],
  [undefined, '', false],
]) {
  const b = block(from);
  check(`“${from}” is shown as “${to}”`, b.where === to && b.exact === exact, b);
}

check(
  'shouting is taken out of the words',
  plain('POSS. W/INTENT _ DUI/OTHER') === 'Poss. with intent, DUI / other',
  plain('POSS. W/INTENT _ DUI/OTHER'),
);

/* ---- what nobody else needs to know ---- */
{
  const at = { lat: 40, lon: -100 },
    s = { id: 'x', kind: 'crime', tz: TZ },
    left = (more, ...titles) => {
      const rows = titles.map((what, id) => ({ id, what, when: Date.UTC(2026, 5, 1, 20), where: 'Main St', ...at }));
      return tidy({ ...s, ...more }, rows, at, 1).rows.map(r => r.what);
    };
  const never = [
    'SUICIDE ATTEMPT',
    'Overdose',
    'WELFARE CHECK',
    'Missing person',
    'Mental health crisis',
    'Sex offender registration',
  ];
  check('calls about somebody’s health, and missing people, are left out', !left({}, ...never).length, left({}, ...never));
  const home = ['DOMESTIC BATTERY', 'Sexual assault', 'Juvenile complaint'];
  check('what happens at home is left out where addresses are exact', !left({ exact: true }, ...home).length);
  check('and stays where they are not', left({}, ...home).length === 3);
  const work = ['FOLLOW UP', 'Foot patrol', 'FOUND PROPERTY', 'TRAFFIC STOP', 'Parking enforcement', '911 HANG UP'];
  check('the daily work of the police is no event', !left({}, ...work).length, left({}, ...work));
  // words of the rules about health that stand in the names of crimes and of places
  const crimes = [
    'Weapon law violations / Ill discharge of firearm',
    'Ill opn mv under infl alc',
    'Hit / run inj / death',
    'Collision involving Death',
    'MVA Minor Injury',
    'Obstructing a Peace Officer, Firefighter, EMS',
    'Assault on medical personnel',
  ];
  check('crimes are not taken for calls about health', left({}, ...crimes).length === crimes.length, left({}, ...crimes));
  // a named crime stays one beside every word that leaves a report out when it stands alone
  const why = (what, detail) =>
      Object.keys(tidy(s, [{ id: 1, what, detail, when: Date.UTC(2026, 5, 1, 20), where: 'Main St', ...at }], at, 1).why)[0],
    weak = [
      'medic',
      'medical',
      'ambulance',
      'homeless person',
      'prisoner',
      'request for assistance',
      'impound',
      'citation',
      'death',
    ],
    lost = [
      ...[
        'Robbery',
        'Shooting',
        'Stabbing',
        'Assault',
        'Burglary',
        'Arson',
        'Criminal solicitation',
        'Hit and run',
        'Kidnapping',
      ],
      ...['Theft', 'Homicide', 'Extortion', 'Sodomy', 'Vandalism', 'Escape', 'Reckless driving', 'Drug possession'],
    ].flatMap(crime => weak.flatMap(w => [`${crime} ${w}`, `${w} - ${crime}`]).filter(t => why(t)));
  check('a named crime is never left out for a word that stands beside it', !lost.length, lost);
  const seen = [
    ['Robbery by Force or Fear Medic'],
    ['Disturbance Medical'],
    ['HOMICIDE', 'CRUELTY TO ELDER/DEPENDENT ADULT WITH LIKELY GBI OR DEATH'],
    ['ALL OTHER OFFENSES', 'LEAVING SCENE OF ACCIDENT/FAILURE TO RENDER AID OR ASSISTANCE'],
    ['Interfer w/emergency req for assistance', 'ASSAULT'],
    ['ESCAPE - PRISONER'],
    ['ONLINE SOLICITATION OF A MINOR'],
    ['PROSTITUTION - SOLICITATION/PROMOTION'],
    ['SOLICITATION OF MURDER'],
    ['ACCIDENT WITH IMPOUND'],
  ].filter(row => why(...row));
  check('neither are those that publishers really wrote', !seen.length, seen);
  const weakAlone = weak.slice(0, -1).filter(t => !why(t));
  check('the same words alone are no crime', !weakAlone.length, weakAlone);
  const strong = ['Mental health', 'Overdose', 'Missing person', 'Suicide'].filter(t => why(`${t} - assault`) !== 'health');
  check('what tells about somebody’s health stays out beside a crime too', !strong.length, strong);
  // offences as the FBI names them, and what callers report; each with every way to write that an ambulance came too
  const notes = [
      '{} Medical',
      '{} Medic',
      '{}, medics',
      '{}, medics on scene',
      '{} / EMS',
      '{}, ambulance called',
      'Medical - {}',
    ],
    offences = [
      ...['Animal cruelty', 'Arson', 'Aggravated assault', 'Simple assault', 'Intimidation', 'Bribery', 'Burglary'],
      ...['Counterfeiting', 'Destruction of property', 'Embezzlement', 'Extortion', 'False pretenses', 'Impersonation'],
      ...['Credit card fraud', 'Identity theft', 'Hacking', 'Gambling offense', 'Murder', 'Negligent manslaughter'],
      ...['Human trafficking', 'Kidnapping', 'Shoplifting', 'Theft from building', 'Motor vehicle theft', 'Pornography'],
      ...['Prostitution', 'Robbery', 'Rape', 'Sodomy', 'Fondling', 'Incest', 'Stolen property offense', 'Weapon law violation'],
      ...['Drug violation', 'Drug equipment violation', 'Bad checks', 'Curfew violation', 'Disorderly conduct', 'Trespass'],
      ...['Driving under the influence', 'Family offenses', 'Liquor law violation', 'Peeping tom', 'Flight to avoid arrest'],
      ...['Sex offences', 'Sex crimes', 'Violence or sexual offence', 'Domestic violence', 'Home invasion', 'Injury to a child'],
      ...[
        'Cutting',
        'Stabbing',
        'Shooting',
        'Shots fired',
        'Explosion',
        'Fireworks',
        'Graffiti',
        'Hostage',
        'Carjacking',
        'Riot',
      ],
      ...['Break and enter', 'Car taken without permission', 'False imprisonment', 'Drunk driver', 'Hit and run', 'Fight'],
      ...['Officer in trouble', 'Officer needs help', 'Hazardous materials', 'Gas leak', 'Violation of a court order', 'UUMV'],
    ],
    hidden = offences.flatMap(t => notes.map(n => n.replace('{}', t)).filter(t => why(t)));
  check('an offence with an ambulance beside it is never left out', !hidden.length, hidden);
  const ill = [
      ...['Sick child', 'Child choking', 'Childbirth', 'Burns', 'Drug reaction', 'Allergic reaction', 'Chest pain', 'Seizure'],
      ...['Intoxicated person', 'Drugs', 'Alcohol', 'Motorist', 'Person in the street', 'Man sleeping in car', 'Elderly person'],
      ...['Injured person', 'Unconscious person', 'Fall', 'Patient', 'Unknown problem', 'Child', 'Alarm', 'Diabetic', 'Trauma'],
    ],
    told = ill.flatMap(t => notes.map(n => n.replace('{}', t)).filter(t => why(t) !== 'health'));
  check('somebody who is ill stays out, whatever else the title says about them', !told.length, told);
  check(
    'an illness is left out without an ambulance too',
    !left({}, 'SENILE PERSON', 'COMMUNICABLE DISEASE', 'CHEST PAIN', 'Unconscious person', 'Seizure').length,
  );
  // the words put in place of a short title have to do with what is left out: none of them may hide a report
  const own = Object.entries(WHOLE).filter(([k, t]) => t && why(k) === 'health');
  check('our own words for a title never make it a call about health', !own.length, own);
  check(
    'an officer, medic or firefighter in trouble is shown',
    left({}, 'dpd dems dfd n tro', 'EMS UNIT NEEDS ASSISTANCE').join('|') ===
      'Officer, medic or firefighter in trouble|Ems unit needs assistance',
    left({}, 'dpd dems dfd n tro', 'EMS UNIT NEEDS ASSISTANCE'),
  );
  const registers = [
    'SEX OFFENDER REGISTRATION',
    'Fail to register - sex offender',
    'VIOLATION AFTER INCARCERATION',
    'Fail Reg Gain/Lv Resid',
    'FL TO REGISTER-SX OFFNS-OTHR J',
    'OFFENDER CHECK',
  ];
  check(
    'registers of offenders are left out for a reason of their own',
    registers.every(t => why(t) === 'register'),
    registers.map(t => why(t)),
  );
  // Sweden: sentences in another language are shown as they came, and nothing is concluded from their words
  const swedish = (type, summary) => {
      const r = sweden({
        id: 1,
        type,
        summary,
        datetime: '2026-06-01 20:00:00 +02:00',
        location: { name: 'Malå', gps: '65.18,18.74' },
      });
      return (
        r && tidy({ id: 'sweden', kind: 'crime', lang: 'sv', tz: 'Europe/Stockholm' }, [r], { lat: 65.18, lon: 18.74 }, 5).rows[0]
      );
    },
    sentence = 'Från Malå: frågor om ett fel på sex bilar, mc och res/hab w/o vapen vid S:t Eriksplan.',
    abroad = swedish('Stöld', sentence),
    other = swedish('Övrigt', 'Man med gun och fire, shooting, sex personer.');
  check('a Swedish sentence stays as it is written', abroad?.detail === sentence && abroad.what === 'Theft', abroad);
  check('and so does the name of the place', abroad?.where === 'Malå', abroad);
  check('its words name no group, no weapon and no fire', other.group === 'other' && !other.guns && !other.fires, other);
  check('a kind without an English word keeps its own', swedish('Ny sort', 'Från Umeå.')?.detail === 'Ny sort. Från Umeå.');
  check(
    'hours of the press office, missing people and illness are no events',
    ![
      swedish('Övrigt', 'Efter klockan 22:00 finns ingen presstalesperson i tjänst.'),
      swedish('Försvunnen person', 'Man i Malå.'),
      swedish('Sjukdom/olycksfall', 'Man i Malå.'),
    ].some(Boolean),
  );
  check(
    'every publisher that writes in another language says so',
    SOURCES.filter(s => /are in (?!English)[A-Z]/.test(s.note)).every(s => /^[a-z]{2}$/.test(s.lang)),
  );
  const medical = ['WORKING CODE', 'Cardiac arrest', 'DOA Medical', 'Transient/Homeless', 'Drowning'].filter(
    t => why(t) !== 'health',
  );
  check('calls for an ambulance are left out under other names too', !medical.length, medical);
  check(
    '“no crime” is only said of what the publisher itself calls so',
    why('Not a crime') === 'none' && why('ANY NON CRIMINAL CHARGE') === 'none' && !why('Not Reportable', 'Eluding'),
  );
  const named = (what, detail) =>
    tidy(s, [{ id: 1, what, detail, when: Date.UTC(2026, 5, 1, 20), where: 'Main St', ...at }], at, 1).rows[0]?.what;
  check(
    'a title that only says how a case is counted gives way to the one that says what it is',
    named('Not Reportable', 'Careless driving causing injury') === 'Careless driving causing injury',
    named('Not Reportable', 'Careless driving causing injury'),
  );
  const burns = (what, detail) =>
    tidy(s, [{ id: 1, what, detail, when: Date.UTC(2026, 5, 1, 20), where: 'Main St', ...at }], at, 1).rows[0].fires;
  check(
    '“Fire” beside a title that says something else is the service that comes',
    !burns('VEHICLE ACCIDENT', 'Fire') &&
      !burns('FIRE ALARM', 'Fire') &&
      burns('Other Incident', 'Fire') &&
      burns('Bushfire', 'Fire'),
  );
  check(
    'a name of a crime keeps to itself what it says about the person',
    named('ASSAULT ON HOMELESS PERSON') === 'Assault' &&
      named('RAPE - 2ND DEGREE (MENTALLY INCAPACITATED)') === 'Rape - 2nd degree',
    [named('ASSAULT ON HOMELESS PERSON'), named('RAPE - 2ND DEGREE (MENTALLY INCAPACITATED)')],
  );
  check(
    'unexplained deaths and registers of persons stay out',
    !left({}, 'SC UNEXPLAINED DEATH', 'FAILURE TO COMPLY - SEX OFFENDER').length,
  );
  const places = ['Hospital / Medical Facility', 'Shelter-Mission / Homeless', 'medical / dental office'].map((place, id) => ({
    ...at,
    id,
    what: 'THEFT',
    place,
    when: Date.UTC(2026, 5, 1, 20 + id),
    where: 'Main St',
  }));
  check('a theft in a hospital is a theft', tidy(s, places, at, 1).rows.length === 3);
  const row = (id, more) => ({ id, what: 'THEFT', when: Date.UTC(2026, 5, 1, 20), where: '6727 Oak Ave', ...at, ...more }),
    got = tidy(
      s,
      [row(1, { lat: 40.00123 }), row(1), row(2, { lat: 0, lon: 0 }), row(3, { lat: 41 }), row(4, { when: NaN })],
      at,
      1,
    );
  check(
    'a dot is no more exact than its words; what has no place is counted; doubles and what is far away are not',
    got.rows.length === 1 && got.rows[0].lat === 40.001 && got.lost === 2 && !got.kept,
    got,
  );
}

/* ---- groups ---- */
for (const [group, ...titles] of [
  [
    'violence',
    'Forcible Fondling',
    'Forcible Sodomy',
    'Sodomy - Juvenile',
    'Sodomy force',
    'Incest',
    'Online solicitation of a minor',
  ],
  ['violence', 'Cruelty to elder', 'Peeping Tom', 'Weapon fire into occupied building'],
  ['other', 'Cruelty to animals', 'Water Rescue', 'High Angle Rescue', 'Armed robbery alarm', 'Obstructing a peace officer'],
  ['violence', 'BATTERY', 'Robbery', 'Weapons violation', 'Vehicular hijacking', 'Shots fired', 'Violence or sexual offence'],
  // what is stolen is stolen, a car too: whoever looks for thefts has to find it
  ['theft', 'MOTOR VEHICLE THEFT', 'Vehicle crime', 'Theft from vehicle', 'Unauthorized use of a vehicle', 'Stolen vehicle'],
  ['theft', 'THEFT', 'Burglary', 'Shoplifting', 'DECEPTIVE PRACTICE', 'Breaking & Entering'],
  ['vehicles', 'Hit and run', 'TRAFFIC ACCIDENT', 'DUI', 'Vehicle collision, no injuries'],
  ['damage', 'CRIMINAL DAMAGE', 'Arson', 'Vandalism', 'Structure fire'],
  // an alarm is no theft and no robbery yet, and somebody who looks suspicious in a car has no accident
  ['other', 'Auto Fire Alarm', 'BURGLARY ALARM', 'Robbery alarm', 'Suspicious person in vehicle', 'SUSPICIOUS VEHICLE'],
  ['drugs', 'NARCOTICS', 'Anti-social behaviour', 'Public order offence', 'CRIMINAL TRESPASS', 'Disorderly conduct'],
  ['other', 'INTERFERENCE WITH PUBLIC OFFICER', 'Other crime', ''],
  // somebody who is alarmed, and a firefighter, are no alarm and no fire
  ['drugs', 'Public Indecency - Exposure of Genitals Causing Alarm to Another', 'Disorderly conduct, annoy or alarm'],
  ['other', 'Officer, medic or firefighter in trouble', 'Medical alarm', 'Alarm to check'],
  ['theft', 'THEFT OF ALARM DEACTIVATION DEVICES'],
])
  for (const t of titles) check(`“${t}” belongs to ${group}`, groupOf(t) === group, groupOf(t));
for (const [t, is] of Object.entries({
  'Shots fired': true,
  'Person with a gun': true,
  'Weapons violation': true,
  'ShotSpotter alert': true,
  'Robbery, armed: handgun': true,
  'Strong arm, no weapon': false,
  'Robbery not armed': false,
  'Robbery, unarmed': false,
  'Fire alarm': false,
  Burglary: false,
  'Dog shot': false,
  Alarm: false,
  Stabbing: true,
  'Person with a knife': true,
  [said('Menacing felony w weap')]: true,
  'Aggravated Assault No Firearm': false,
  'Robbery No Firearm': false,
  'Armed robbery alarm': false,
  'Alarm, armed robbery': false,
  'Armed robbery': true,
  'Weapon fire into occupied building': true,
}))
  check(`“${t}” is ${is ? '' : 'not '}about weapons`, armed(t) === is);
for (const [t, is] of Object.entries({
  Wildfire: true,
  'Structure fire': true,
  'Grass Fire': true,
  'Smoke Investigation': true,
  ARSON: true,
  'Auto Fire Alarm': false,
  'Shots fired': false,
  Fireworks: false,
  'Smoke detector': false,
  'Assist by Fire': false,
  'False report of a fire': false,
  'Explosion no fire': false,
  'Weapon fire into occupied building': false,
  'Water Rescue': false,
  'Alarms of Fire': false,
  'Fire Protection Equipment, Tampering with': false,
  'Fire in a building': true,
}))
  check(`“${t}” is ${is ? '' : 'not '}about a fire`, burning(t) === is);
check('the description helps when the title says nothing', groupOf('OTHER OFFENSE', 'Harassment by telephone') === 'violence');
check('but not the place in it', groupOf('OTHER OFFENSE', 'Other, parking lot') === 'other');

/* ---- one incident is one line ---- */
{
  const at = { lat: 40, lon: -100 },
    s = { id: 'x', kind: 'crime', tz: TZ },
    when = Date.UTC(2026, 5, 1, 20),
    row = (id, what, more) => ({ id, what, when, where: 'Main St', ...at, ...more });
  // Cleveland wrote the same number on every new report when its counter had run out
  const stuck = Array.from({ length: 6 }, (_, i) => row(2147483647, 'THEFT', { when: when + i * 36e5 }));
  /* several calls about one thing */
  const live = { ...s, id: 'x', kind: 'live' },
    rang = (id, when, more) => ({
      ...row(id, 'House fire'),
      when: Date.UTC(2026, 5, 1, 20, 5, when),
      where: '120 Oak Ave',
      ...more,
    }),
    twice = tidy(live, [rang(1, 3), rang(2, 41), rang(3, 75), rang(4, 9, { detail: 'Shed' })], at, 1).rows;
  check(
    'calls of the same kind, minute and block are one line that says how many there were',
    twice.length === 3 && twice.filter(r => r.calls === 2).length === 1,
    twice.map(r => [r.what, r.detail, r.calls]),
  );
  check(
    'but they stay apart in the copies that the builder makes, as crimes, and where only an area is known',
    tidy({ ...live, apart: true }, [rang(1, 3), rang(2, 41)], at, 1).rows.length === 2 &&
      tidy(s, [rang(1, 3), rang(2, 41)], at, 1).rows.length === 2 &&
      tidy({ ...live, spot: 12 }, [rang(1, 3), rang(2, 41)], at, 1).rows.length === 2 &&
      tidy(live, [rang(1, 3, { where: '' }), rang(2, 41, { where: '' })], at, 1).rows.length === 2,
  );
  const page = new URL(translated({ s: { lang: 'sv' }, detail: 'En man greps & en bil stals' }));
  check(
    'a description in another language has a page that translates it',
    page.origin === 'https://translate.google.com' &&
      page.searchParams.get('sl') === 'sv' &&
      page.searchParams.get('tl') === 'en' &&
      page.searchParams.get('text') === 'En man greps & en bil stals',
    page.href,
  );
  const sent = (days, more) =>
    lateness({ s: { ...s, lag: 5, late: 'about 5 days later', ...more }, all: [{ when: Date.now() - days * DAY }] });
  check(
    'how late a list is comes from its newest report, and from what is known where nothing has happened for long',
    /^the newest here is from \d+ \w+ \d{4}, 3 days ago$/.test(sent(3)) &&
      /^published about 5 days later, and the newest here is from .*, 40 days ago$/.test(sent(40)) &&
      /^the newest here is of \w+ \d{4}$/.test(sent(40, { coarse: 'month' })) &&
      lateness({ s: { ...s, late: 'about 5 days later' } }) === 'published about 5 days later',
    [sent(3), sent(40)],
  );
  const left = tidy(s, [row(1, 'OVERDOSE'), row(2, 'THEFT'), { ...row(3, 'THEFT'), lat: 0, lon: 0 }], at, 1),
    far = { found: left.raw.found.map(r => ({ ...r, k: 6 })), lost: left.raw.lost };
  check(
    'what is left out can be counted again for a shorter time and a smaller circle',
    left.lost === 1 &&
      left.kept === 1 &&
      tally(left.out).kept === 1 &&
      tally(left.out, Infinity).kept === 0 &&
      gather(s, left.raw, 1).kept === 1 &&
      gather(s, far, 5).kept === 0,
    left,
  );
  {
    // the worse half of an incident happened a street further on, outside the smaller circle
    const two = tidy(
        s,
        [
          row('2b', 'BATTERY', { case: 'two', lat: at.lat + 0.01 }),
          row('2a', 'VANDALISM', { case: 'two' }),
          row('2c', 'VANDALISM', { lat: at.lat + 0.0093 }),
        ],
        at,
        2,
      ),
      say = x => x.rows.map(r => r.what + (r.n || '')).join(),
      small = [gather(s, two.raw, 1), gather(s, two.raw, 2), gather(s, two.raw, 2)].map(say);
    check(
      'a smaller circle made of a larger answer holds what the publisher would have given for it, and the larger one all of it again',
      small[0] === 'Vandalism' && small[1] === small[2] && small[1] === say(two) && /Battery2/.test(small[1]),
      small,
    );
    const alone = tidy(
        s,
        [row('3a', 'BATTERY', { case: 'x' }), row('3b', 'VANDALISM', { case: 'x', lat: at.lat + 0.01 })],
        at,
        2,
      ),
      [one] = gather(s, alone.raw, 1).rows;
    check(
      'and its words are looked through anew',
      says(one, 'battery') && !says(one, 'vandalism') && says(gather(s, alone.raw, 2).rows[0], 'vandalism'),
      one,
    );
    check(
      'what lies a little outside the circle is not in it',
      tidy(s, [row(1, 'THEFT', { lat: at.lat + 0.0093 }), row(2, 'THEFT', { lat: at.lat + 0.0088 })], at, 1).rows.length === 1,
    );
  }
  check('reports that all carry one and the same number are not taken for one', tidy(s, stuck, at, 1).rows.length === 6);
  check(
    'neither are those without a number',
    tidy(s, [row('', 'THEFT'), row('', 'BATTERY'), row(null, 'ARSON')], at, 1).rows.length === 3,
  );
  check('but a report that came twice is there once', tidy(s, [row(5, 'THEFT'), row(5, 'THEFT')], at, 1).rows.length === 1);
  const one = tidy(
      s,
      [
        row('1a', 'VANDALISM', { case: '26-1' }),
        row('1b', 'BATTERY', { case: '26-1' }),
        row('1c', 'Weapons violation', { case: '26-1' }),
        row('2', 'THEFT', { case: '26-2' }),
      ],
      at,
      1,
    ).rows,
    whole = one.find(r => r.n);
  check(
    'several offences of one case are one line, named after the gravest, and none of them is lost',
    one.length === 2 &&
      whole.n === 3 &&
      whole.group === 'violence' &&
      whole.guns &&
      ['violence', 'damage'].every(g => whole.groups.includes(g)) &&
      [whole.what, ...whole.also].length === 3,
    one,
  );
  check(
    'one case at two ends of the town stays two',
    tidy(s, [row(1, 'THEFT', { case: 'A' }), row(2, 'THEFT', { case: 'A', lat: 40.05 })], at, 20).rows.length === 2,
  );
  const house = tidy({ ...s, exact: true }, [row(1, 'THEFT', { case: 'B' }), row(2, 'DOMESTIC BATTERY', { case: 'B' })], at, 1);
  check('where addresses are exact, a case with something from a home in it is left out whole', !house.rows.length, house);
  const got = tidy(s, [row(1, 'OVERDOSE'), row(2, 'TRAFFIC STOP'), row(3, 'Foot patrol'), row(4, 'THEFT')], at, 1);
  check(
    'what is left out is counted by its reason',
    got.kept === 3 && got.why.health === 1 && got.why.daily === 2 && WHY.every(([k, t]) => k && t),
    got.why,
  );
}

/* ---- words that everybody can read ---- */
for (const [from, to] of [
  ['AGG ASSAULT W/ DEADLY WEAPON', 'Aggravated assault with deadly weapon'],
  ['MVA Non Injury', 'Accident, nobody hurt'],
  ['DUI ANY DRUG', 'DUI any drug'],
  ['TFMV- Petty Theft From Motor Vehicle', 'Petty Theft From Motor Vehicle'],
  ['BFMV, Theft Of Motor Vehicle Parts/Acc', 'Theft Of Motor Vehicle Parts'],
  ['Bmv - preliminary investigation', 'Break-in into a car - preliminary investigation'],
  ['DUI DRUNK DRIVER', 'Drunk driver'],
  ['ANNOYING TELEPHONE CALL', 'Annoying telephone call'],
  ['Weapon law viol', 'Weapon law violation'],
  ['Simple asslt', 'Simple assault'],
  ['Theft of property-$1,000 or less', 'Theft of property, up to $1,000'],
  ['Domdos', 'Kind not explained by the source (Domdos)'],
  ['THEFT F/AUTO', 'Theft from a car'],
  ['14-224(A)* EVADE RESPONSIBILITY', 'Evade responsibility'],
  ['THEFT OF MEDICAL RECORDS 1ST 218A.322 41849 90Z', 'Theft of medical records 1st'],
  ['41.24(A), Trespass On Pvt Property', 'Trespass On Pvt Property'],
  ['SEX CRIME:LEWD ACT-CHILD 14-15/SUSP 10YRS OLDR', 'Sex crime: lewd act-child 14-15'],
  ['Assault, Aggravated - Deadly Weapon - Int/Kn', 'Assault, Aggravated - Deadly Weapon'],
  ['RECOVERED O/S STOLEN', 'Vehicle found again, stolen in another place'],
  ['CMP CHLDPORN/EXPLOIT', 'Child pornography or exploitation of a child'],
  ['Robbery by Force or Fear Medic', 'Robbery by Force or Fear, ambulance called'],
  ['ASSAULT W/DEADLY WEAPON:NOT F/ARM', 'Assault with deadly weapon: not a firearm'],
  ['ILL DISCHARGE OF FIREARM', 'Illegal discharge of firearm'],
  // short forms that mean several things
  ['THEFT OF PROP (AUTO ACC) <$100 - (NOT EMP)', 'Theft of property (car parts), up to $100 - (not emp)'],
  ['CHILD ABUSE W/POSS GBI/DTH', 'Child abuse with possible great bodily injury / death'],
  ['DIST OF SEXUALLY EXPLICIT IMAGES', 'Distribution of sexually explicit images'],
  ['DIST PEACE', 'Disturbing the peace'],
  ['Dis Conduct', 'Disorderly Conduct'],
  ['THEFT BY FAIL TO MAKE REQ DISP OF PROPERTY', 'Theft by fail to make required disposition of property'],
  ['HARASSMENT-REPEATED ELECTRONIC COMM - THREAT', 'Harassment-repeated electronic communication - threat'],
  ['COMP THEFT', 'Computer theft'],
  ['DRIV:SUSP/ETC LIC', 'Driv: suspended / etc lic'],
  ['FALSE PRETENSE/SWINDL/CONF GAM', 'False pretense / swindl / confidence game'],
  ['TRAF IN MARIJUANA', 'Trafficking in marijuana'],
  ['MVI REQUIRED/EXPIRED', 'Vehicle inspection required / expired'],
  ['OBSTRUCT CRIMINAL INVEST', 'Obstruct criminal investigation'],
  ['GREAT WESTERN HWY', 'Great western highway'],
  ['RCVD STLN VEH FOR OTHER AGENCY', 'Recovered stolen vehicle for other agency'],
  // amounts in the signs of the law: they go without the space to the next word, and sums of money are written out
  ['POSS CONT SUB PEN GRP 1-A AU <20 DFZ IAT', 'Possession controlled substance in a drug-free zone'],
  ['POSS CONT SUB PEN GRP 2 1G < DFZ', 'Possession controlled substance in a drug-free zone'],
  ['POSS CONT SUB PEN GRP 1/1-B > OR EQUALS 1G<4G', 'Possession controlled substance'],
  ['Man Del CS PG 2 or 2A>=4G<400G', 'Making or selling controlled substance'],
  ['POSS MARIJUANA >2OZ< OR EQUAL 4OZ', 'Possession marijuana'],
  ['POS CON SUBST OR>1/2 OZ CANBIS', 'Pos con subst or canbis'],
  ['ILLEGAL DUMPING COMM >5LBS< 200LBS OR >5GAL<200 CFT HSC 365.012(f)(2)', 'Illegal dumping commercial'],
  ['THEFT FROM BUILDING> OR EQUAL $100<$750 (NOT SHOPLIFT)', 'Theft from building, $100 to $750 (not shoplift)'],
  ['COLLISION INV DAMAGE TO VEHICLE > OR EQUAL $200', 'Collision inv damage to vehicle, $200 or more'],
  ['Cybercrime $300 or more but < $1K', 'Cybercrime $300 or more but less than $1K'],
  ['TBUT OR DISP AUTO $1,000 < $10,000', 'Theft: auto, $1,000 to $10,000'],
  ['THEFT OF PROP MISLAID $1,000 < $10,000514.050(1)(B) 23476 23H', 'Theft of property mislaid, $1,000 to $10,000'],
  ['IL SALE MANUF.CONTR DRUGS', 'Il sale make contr drugs'],
  // a publisher that cuts its titles cuts the sums too
  ['Auto Theft-Theft prop>=$750<$2', 'Auto Theft-Theft property, $750 or more'],
  ['FINANCIAL ABUSE ELDERLY >=$30K<$150', 'Financial abuse elderly, $30k or more'],
  ['Theft cattle/horse/exotic LS<$30', 'Theft cattle / horse / exotic LS'],
  ['Crim IMP/INT PUB SERVICE <$30,0', 'Criminal IMP / INT PUB SERVICE'],
  ['PC 32.21(e-1)(5) Forgery Financial Instrument >=$3', 'Forgery Financial Instrument'],
  ['DWI BAC > OR EQUAL TO 0.15', 'DWI, much alcohol'],
  ['TRADEMARK COUNTERFEITING > OR EQUAL TO $100 < $750 PC32.23 (e2)', 'Trademark counterfeiting, $100 to $750'],
  ['CONC PRICE TAG > OR EQUAL TO $2500 BUT <$30K', 'Conc price tag, $2500 or more but less than $30k'],
  // one letter with two meanings: a class of crimes in Texas
  ['ASSAULT C', 'Assault, class C'],
  ['LOCATION RESTRICT KNIFE CLS C', 'Location restrict knife class C'],
  ['Invade Privacy, Elec Track Device', 'Invade Privacy, electronic Track Device'],
  ['THEFT OF PROP (E-BIKE/ELEC SCOOTER)', 'Theft of property (e-bike / electric scooter)'],
  ['Smoke/Elec Smell Inside', 'Smoke / electrical Smell Inside'],
  ['Petty Theft (Prior Special Conviction Sex Reg Required), Shoplifting', 'Petty Theft, Shoplifting'],
  // titles that are only known once their short forms are words
  ['theft unauth use of ftd', 'Theft with a bank card'],
  ['MMDP - MISD MARIJUANA DIVERISON PROGRAM', 'Marijuana, a small amount'],
  ['UUMV Medical', 'Car taken without permission, ambulance called'],
  ['Assault on EMS', 'Assault on EMS'],
  ['', ''],
])
  check(`“${from}” is shown in whole words`, said(from) === to, said(from));
{
  const all = ['MVA', 'AGG ASSAULT', 'BURG RES', 'VEH THEFT', 'DUI', 'Theft', 'ROBBERY - GUN'].map(t => said(t));
  check(
    'and words that are clear already stay as they are',
    all.every(t => said(t) === t),
    all,
  );
  // what is shown came through once already where a copy of it is kept
  const twice = Object.keys(WHOLE).filter(t => said(said(t)) !== said(t));
  check('and our own words do too', !twice.length, twice);
}

/* ---- what is measured with ---- */
{
  const made = Intl.DateTimeFormat;
  let n = 0;
  Intl.DateTimeFormat = function (...a) {
    n++;
    return new made(...a);
  };
  for (let i = 0; i < 500; i++) dated({ when: Date.UTC(2026, 5, 1, 20, i) }, 'America/Boise');
  Intl.DateTimeFormat = made;
  check('writing five hundred times makes one clock and not five hundred', n <= 1, n);
}

/* ---- the real list ---- */
{
  const bad = SOURCES.flatMap(s => {
    const no = [];
    if (!/^[a-z0-9-]+$/.test(s.id)) no.push('id');
    if (!/^[A-Z]{2}$/.test(s.land)) no.push('land');
    if (!s.name || !s.area || !s.owner) no.push('words');
    if (!['crime', 'live'].includes(s.kind)) no.push('kind');
    if (!/^https:\/\//.test(s.page) || !s.terms?.[0] || !/^https:\/\/|^$/.test(s.terms[1] ?? '')) no.push('links');
    if (!s.late || !/ later/.test(s.late)) no.push('late');
    if (!Number.isFinite(s.lag) || ![undefined, 'day', 'month'].includes(s.coarse)) no.push('lag');
    if (typeof s.ask !== 'function' || !(s.reach > 0) || !covers(s, s)) no.push('place');
    try {
      there(0, s.tz);
      if (!s.tz) no.push('clock');
    } catch {
      no.push('clock');
    }
    return no.length ? [`${s.id}: ${no}`] : [];
  });
  check('every publisher in the list is complete', !bad.length, bad);
  const open = SOURCES.filter(s => s.whole);
  check(
    'the live list has services to ask, all of them live',
    open.length > 15 && open.every(s => s.kind === 'live' && s.reach > 0),
    open.map(s => s.id),
  );
  check('no publisher is there twice', new Set(SOURCES.map(s => s.id)).size === SOURCES.length);
  const list = readFileSync(new URL('../docs/SOURCES.md', import.meta.url), 'utf8'),
    unnamed = SOURCES.filter(s => !list.includes(`[${s.name}](${s.page})`)).map(s => s.id);
  check('docs/SOURCES.md names every publisher with its page', !unnamed.length, unnamed);
  const at = (lat, lon) => SOURCES.filter(s => covers(s, { lat, lon }, 1)).map(s => s.id);
  check(
    'London and Chicago are covered, the open sea is not',
    at(51.5, -0.12).includes('uk') && at(41.88, -87.63).includes('chicago') && !at(0, -30).length,
  );
}
/* The roads of California: only what happened on the road, and nothing that the officers write to each other. */
{
  const s = SOURCES.find(s => s.id === 'california'),
    log = (id, type, place, area, at) =>
      `<Log ID = "${id}">\n<LogTime>"Jan 1 2027  8:43PM"</LogTime><LogType>"${type}"</LogType><Location>"${place}"</Location><LocationDesc>"JOHN DOE"</LocationDesc><Area>"${area}"</Area><LATLON>"${at}"</LATLON><LogDetails><details><IncidentDetail>"RP IS JOHN DOE"</IncidentDetail></details></LogDetails></Log>`,
    rows = highway(
      `<State><Dispatch>${[
        log('a', '1183-Trfc Collision-Unkn Inj', 'I5 N / Sr44 E Onr', 'Redding', '40304249:121005666'),
        log('b', 'FEATHER-Missing Indigenous', 'Main St', 'Ukiah', '40304249:121005666'),
        log('c', '1144-Fatality', 'Main St', 'Ukiah', '40304249:121005666'),
        log('d', 'CLOSURE of a Road', '2600 Mm395 N Las 26.00', 'Fr', '0:0'),
        log('e', '1125A-Animal Hazard', '11204 Sr89', 'Quincy', '40304249:121005666'),
        log('f', '1125-Traffic Hazard', 'I10 W Eo / Wabash Ave', 'San Bernardino', '34058000:117145000'),
      ].join('')}</Dispatch></State>`,
      s.tz,
    );
  check(
    'of the list of the Highway Patrol only crashes, hazards and closed roads are read, in plain words',
    rows.map(r => [r.what, r.where, r.lat, r.lon].join('|')).join('\n') ===
      [
        'Crash, not known whether anybody is hurt|I-5 N / SR 44 E on-ramp, Redding area|40.304249|-121.005666',
        'Closed road|Route 395 N, mile 26.00||',
        'Animal on the road|11204 SR 89, Quincy area|40.304249|-121.005666',
        'Traffic hazard|I-10 W, east of Wabash Ave, San Bernardino area|34.058|-117.145',
      ].join('\n') &&
      rows[0].when === Date.UTC(2027, 0, 2, 4, 43) &&
      !/DOE/.test(JSON.stringify(rows)),
    rows,
  );
  const at = (lat, lon) => covers(s, { lat, lon }, 1);
  check(
    'it stands for California and not for its neighbours',
    at(34.05, -118.25) && at(38.94, -119.98) && !at(39.53, -119.81) && !at(36.17, -115.14),
  );
  let failed = '';
  try {
    highway('<html>Sorry</html>', s.tz);
  } catch (e) {
    failed = e.message;
  }
  check('a page in place of the list is a fault', /other than the list/.test(failed));
  const good = async () => [{ id: 1 }],
    bad = async () => {
      throw new Error('no');
    },
    ask = async (now, old) => {
      const q = { made: 5 },
        l = await both(q, now(), old()).catch(() => 'none');
      return [l.length, !!q.partly, q.made];
    };
  check(
    'it is called a copy only when the list itself did not come, and incomplete when one of the two is missing',
    JSON.stringify([await ask(good, good), await ask(good, bad), await ask(bad, good)]) ===
      JSON.stringify([
        [2, false, undefined],
        [1, true, undefined],
        [1, true, 5],
      ]),
    [await ask(good, good), await ask(good, bad), await ask(bad, good)],
  );
}
/* What two of them make of a real answer, shortened. */
{
  const ask = (id, more) => {
      const s = SOURCES.find(s => s.id === id);
      return s.ask(question(s, { lat: 41.88, lon: -87.63, km: 1, days: 30, limit: 5, ...more }));
    },
    asked = [];
  const [c] = await ask('chicago', {
    get: async u => (
      asked.push(new URL(u)),
      [
        {
          id: '1',
          date: '2026-12-22T13:05:00.000',
          block: '045XX N KENNETH AVE',
          primary_type: 'THEFT',
          description: 'OVER $500',
          location_description: 'STREET',
          arrest: false,
          location: { latitude: '41.96', longitude: '-87.73' },
        },
      ]
    ),
  });
  check(
    'Chicago: a report is read',
    c.when === Date.UTC(2026, 11, 22, 19, 5) && +c.lat === 41.96 && c.where === '045XX N KENNETH AVE',
    c,
  );
  check(
    'Chicago: only the circle and the time are asked for',
    /within_circle\(location,41.88,-87.63,1000\)/.test(asked[0].searchParams.get('$where')) &&
      asked[0].searchParams.get('$limit') === '5',
    asked,
  );
  const months = ['2026-10', '2026-09', '2026-08', '2026-07'],
    uk = await ask('uk', {
      days: 90,
      get: async u =>
        u.includes('street-dates')
          ? months.map(date => ({ date }))
          : [
              {
                id: +u.match(/date=\d+-(\d+)/)[1],
                category: 'burglary',
                month: u.match(/date=([\d-]+)/)[1],
                location: { latitude: '51.5', longitude: '-0.1', street: { name: 'On or near High Street' } },
                outcome_status: { category: 'Under investigation' },
              },
            ],
    });
  check('England: 90 days are the three newest months', uk.map(x => x.id).join() === '10,9,8', uk);
}
/* Cities that write in a way of their own. */
{
  const ask = (id, more) => {
      const s = SOURCES.find(s => s.id === id);
      return s.ask(question(s, { lat: s.lat, lon: s.lon, km: 5, days: 10, limit: 9, ...more }));
    },
    when = Date.now() - DAY,
    features = (...rows) => ({ features: rows.map(attributes => ({ attributes, geometry: { x: -83.1, y: 42.36 } })) }),
    where = u => new URL(u).searchParams.get('where');
  let asked = [];
  const [cold] = await ask('boulder', {
    get: async () => ({
      features: [
        {
          attributes: {
            master_incident_number: 'B1',
            problem: 'Theft C',
            address: '45XX BROADWAY',
            response_date: Date.now() - DAY,
          },
          geometry: { x: -87.63, y: 41.88 },
        },
      ],
    }),
  });
  check('and in Boulder it is a call about something that is over', said(cold.what) === 'Theft, a while ago', cold);
  const crimes = await ask('detroit', {
    get: async u => (
      asked.push(u),
      features(
        { incident_entry_id: '1-1', report_number: '7', offense_description: 'CSC 1ST DEGREE - SOMETHING ELSE   ', incident_occurred_at: when }, // prettier-ignore
        { incident_entry_id: '1-2', report_number: '7', offense_description: 'RETAIL FRAUD - THEFT', incident_occurred_at: when },
      )
    ),
  });
  check(
    'Detroit: a kind says no more than it has to, and the offences of one report belong together',
    crimes.map(x => [x.case, x.what].join()).join('|') === '7,SEXUAL ASSAULT, 1ST DEGREE|7,THEFT FROM A SHOP',
    crimes,
  );
  check('Detroit: what turned out to be nothing is not asked for', /case_status<>'UNFOUNDED'/.test(where(asked[0])), asked);
  {
    // its server gives up on an area and a time together, so the newest reports of the whole city are turned over page by page
    const old = Date.now() - 4000 * DAY,
      page = (n, oldest, more = true) => ({
        exceededTransferLimit: more,
        features: Array.from({ length: 400 }, (_, i) => ({
          attributes: {
            incident_entry_id: `${n}-${i}`,
            report_number: `${n}-${i}`,
            offense_description: 'ROBBERY',
            incident_occurred_at: i === 5 ? old : i === 6 ? Date.now() - DAY : Date.now() - oldest * DAY,
            rms_row_id: 9000 - n * 400 - i,
          },
          geometry: i % 2 ? { x: -83.1, y: 42.36 } : { x: -83.1, y: 42.45 }, // every second one 10 km to the north
        })),
      }),
      turned = async (pages, more) => {
        const asked = [];
        let q;
        const s = SOURCES.find(s => s.id === 'detroit'),
          get = async u => {
            const p = pages[asked.push(u) - 1];
            if (p instanceof Error) throw p;
            return p;
          },
          rows = await s
            .ask((q = question(s, { lat: s.lat, lon: s.lon, km: 5, days: 10, limit: 5000, get, ...more })))
            .catch(e => e.message);
        return { rows, asked, q };
      },
      full = await turned([page(0, 3), page(1, 8), page(2, 30), page(3, 40)]),
      half = await turned([page(0, 3), new Error('No answer in time')]),
      none = await turned([new Error('No answer in time')]),
      year = await turned([page(0, 300, false)], { days: 400 });
    check(
      'Detroit: no area is asked for, each page goes on where the last one ended, and it stops where the time is over',
      full.asked.length === 3 &&
        full.asked.every(u => !/geometry=/.test(u) && !/timestamp/.test(where(u))) &&
        /rms_row_id<8601$/.test(where(full.asked[1])) &&
        /rms_row_id<8201$/.test(where(full.asked[2])),
      full.asked,
    );
    check(
      'and only what is in the circle and in the time is left of them, whenever it came in',
      full.rows.length === 2 * 199 && full.rows.every(r => r.lat === 42.36 && r.when > Date.now() - 11 * DAY) && !full.q.partly,
      full.rows.length,
    );
    check(
      'a page that does not come is told, and what came before it is shown',
      half.rows.length === 199 && half.q.partly && none.rows === 'No answer in time',
      [half.rows.length, none.rows],
    );
    check('over a year its area is asked for, which has few rows then', /geometry=/.test(year.asked[0]), year.asked);
  }
  const la = (nibr_code, nibr_description) => ({
      uniquenibrno: nibr_description,
      nibr_code,
      nibr_description,
      date_occ: '2026-12-20T00:00:00.000',
      time_occ: '1200',
      lat: '34.05',
      lon: '-118.24', // prettier-ignore
    }),
    city = await ask('los-angeles', {
      get: async () => [
        la('290', '594(B)(1) - PC - F - Vandalism - Deface Property - 290'),
        la('36B', '261.5 - PC - F - Sex With Minor - 36B'),
        la('', '21453(A) - VC - I - Fail Stop At Red -'),
      ],
    });
  check(
    'Los Angeles: titles are words and no numbers of laws',
    city.map(x => x.what).join('|') === 'Vandalism|Statutory rape|Fail Stop At Red' && city.every(x => !/\d/.test(x.detail)),
    city,
  );
  const forms = await ask('kansas-city', {
      look: async u => ({ results: [{ resource: { id: 'set', name: new URL(u).searchParams.get('names') } }] }),
      get: async () => [
        { report: '1', offense: 'Alcohol Influence Report', description: 'Driving Under the Influence' },
        { report: '2', offense: 'Dead Body', description: 'Murder and Nonnegligent Manslaughter' },
        { report: '3', offense: 'Stealing', description: 'All Other Larceny' },
      ],
    }),
    bay = await ask('san-francisco-fire', {
      get: async () => [
        { incident_number: '1', call_type: 'Water Rescue', call_type_group: 'Fire' },
        { incident_number: '2', call_type: 'Structure Fire / Smoke in Building', call_type_group: 'Alarm' },
      ],
    });
  check(
    'Kansas City: a report named after its form is called what it is about',
    forms
      .slice(0, 3)
      .map(x => x.what)
      .join('|') === 'Driving Under the Influence|Murder and Nonnegligent Manslaughter|Stealing',
    forms,
  );
  check(
    'San Francisco: a rescue is no fire because the fire service came',
    bay.map(x => burning(`${x.what} ${x.detail}`)).join() === 'false,true',
    bay,
  );
  const north = await ask('seattle', {
    get: async u => (
      asked.push(u),
      [
        {
          offense_id: '1',
          nibrs_offense_code_description: 'Not Reportable to NIBRS',
          nibrs_crime_against_category: 'NOT_A_CRIME',
        },
        { offense_id: '2', nibrs_offense_code_description: 'Robbery', nibrs_crime_against_category: 'PROPERTY' },
      ]
    ),
  });
  check(
    'Seattle: what its own column calls no crime is called so, and nothing else',
    north.map(x => x.what).join('|') === 'Not a crime|Robbery' && /nibrs_crime_against_category/.test(asked.at(-1)),
    north,
  );
  asked = [];
  const calls = await ask('boise-calls', {
    get: async u => (
      asked.push(u),
      features(
        { CADIncidentNumber: 'b1', IncidentCategory: 'Society Crimes', GEOID: '16001000900', ResponseDateTimeUTC: when },
        { CADIncidentNumber: 'b2', IncidentCategory: 'Crash', GEOID: '16001999999', ResponseDateTimeUTC: when },
      )
    ),
    look: async () => features({ GEOID: '16001000900', INTPTLAT: '+43.6', INTPTLON: '-116.2' }),
  });
  check(
    'Boise: calls stand in the middle of their census tract, and those of other tracts are left out',
    calls.map(x => [x.id, x.what, x.lat, x.lon].join()).join() ===
      'b1,Disorder, drugs and other offences against the public,43.6,-116.2',
    calls,
  );
  check(
    'Boise: calls about somebody’s health are not even asked for',
    asked.every(u => !/mental/i.test(where(u))),
    asked,
  );
  asked = [];
  // 209 squares lie within 5 km of the middle of Phoenix. Its server refuses a question that names them all at once.
  const squares = Array.from({ length: 209 }, (_, i) => 'BG' + (10 + i)),
    ring = [[[-112.08, 33.44], [-112.07, 33.44], [-112.07, 33.45], [-112.08, 33.44]]], // prettier-ignore
    called = await ask('phoenix', {
      // the table of a new year is looked up in the city's catalogue
      look: async u =>
        u.includes('package_show')
          ? { success: true, result: { resources: [{ name: new Date().getUTCFullYear() + ' Calls for Service', id: 'new' }] } }
          : { features: squares.map(g => ({ attributes: { GRID_NUMBER: g }, geometry: { rings: ring } })) },
      get: async u => {
        asked.push(u);
        const sql = new URL(u).searchParams.get('sql'),
          names = sql.match(/BG\d+ */g);
        return { success: true, result: { records: names.slice(0, 1).map(GRID => ({ INCIDENT_NUM: GRID + /FROM "(.*?)"/.exec(sql)[1], GRID, CALL_RECEIVED: '12/22/2026 01:05:00 PM' })) } }; // prettier-ignore
      },
    });
  check(
    'Phoenix: a wide circle is asked for in parts that its server takes, and no square is forgotten',
    asked.every(u => u.length < 2000) &&
      new Set(asked.flatMap(u => new URL(u).searchParams.get('sql').match(/BG\d+/g))).size === 209 &&
      called.length === asked.length,
    asked.map(u => u.length),
  );
  const year = 2031,
    title = `Metro Nashville Police Department Calls for Service - ${year}`,
    tables = [],
    RealDate = Date,
    now = Date.UTC(year, 5, 12);
  globalThis.Date = class extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [now]));
    }
    static now = () => now;
  };
  let n;
  try {
    [n] = await ask('nashville-reports', {
      get: async u => (
        tables.push(u.split('/query')[0]),
        features({ Event_Number: 'n1', Tencode_Description: 'VEHICLE ACCIDENT - PERSONAL INJURY', Block: 1200, Street_name: 'BROADWAY', Call_Received: now }) // prettier-ignore
      ),
      look: async () => ({
        results: [
          { title: title + ' (old)', url: 'https://a.test/0' },
          { title, url: 'https://b.test/new/FeatureServer' },
        ],
      }),
    });
  } finally {
    globalThis.Date = RealDate;
  }
  check(
    'Nashville: the table of a new year is looked up by its name',
    tables.join() === 'https://b.test/new/FeatureServer/0' &&
      n.what === 'ACCIDENT, PERSONAL INJURY' &&
      n.where === '1200 block of BROADWAY',
    [tables, n],
  );
  /* Washington: the last 30 days have a list of their own, and every year a layer that is found by its name */
  const dc = async days => {
      const from = [],
        y = new Date().getUTCFullYear(),
        names = [`Crime Incidents - ${y - 1}`, `Crime Incidents - ${y}`, 'Crime Incidents - Last 30 Days', 'Stops'],
        rows = await ask('washington', {
          days,
          look: async () => ({ layers: names.map((name, i) => ({ id: 70 + i, name })) }),
          get: async u => (
            from.push(+/FeatureServer\/(\d+)/.exec(u)[1]),
            features({ CCN: from.length, OFFENSE: 'THEFT/OTHER', METHOD: 'OTHERS', BLOCK: '1 - 99 BLOCK OF A ST', REPORT_DAT: when }) // prettier-ignore
          ),
        });
      return [rows.length, ...from.sort()];
    },
    short30 = await dc(31),
    long91 = await dc(400);
  check(
    'Washington: more than 30 days come from the layers of the years',
    short30.join() === '1,39' && long91.join() === '2,70,71',
    [short30, long91],
  );
  const alarm = (state, Agency, more = '') =>
    canberra({
      state,
      guid: '5',
      point: { coordinates: ['-35.2', '149.1'] },
      description: `Incident: X<br />Location: Hazel Way, Lyneham ACT 2602<br />Status: On Scene<br />Suburb: LYNEHAM<br />Type: HOUSE FIRE<br />Agency: ${Agency}<br />Incident Number: 5<br />Time of Call: 01 Jan 2027 08:43:00${more}`,
    });
  const fire = alarm('ACT', 'Fire');
  check(
    'Canberra: a fire is read, on the clock there',
    fire.what === 'HOUSE FIRE' && fire.when === Date.UTC(2026, 11, 31, 21, 43) && fire.lat === -35.2 && fire.lon === 149.1,
    fire,
  );
  check(
    'Canberra: calls for ambulances and the state around it are left out',
    !alarm('ACT', 'Ambulance') && !alarm('NSW', 'Fire'),
  );
}
/* What is happening now. */
{
  const at = (text, tz) => new Date(american(text, tz)).toISOString();
  check(
    'American dates are read, with and without AM and PM',
    at('12/30/2026 8:42:26 AM', 'America/Chicago') === '2026-12-30T14:42:26.000Z' &&
      at('12/30/2026 12:05:00 AM', 'America/Chicago') === '2026-12-30T06:05:00.000Z' &&
      at('12/30/26 17:59', 'America/Los_Angeles') === '2026-12-31T01:59:00.000Z' &&
      Number.isNaN(american('soon', 'America/Chicago')),
  );
  const said = [
    ['ASLT - PERSON SHOT OR SHOT AT', true],
    ['SHOTS HEARD - DELAY', true],
    ['WEAPN - GUN,DEADLY WPN (NO THRTS/ASLT/DIST)', true],
    ['PROPERTY - FOUND GUN, SHELLCASINGS', true],
    ['TRU - ASLT - WITH OR W/O WPNS (NO SHOOTINGS)', false],
    ['ASLT - CRITICAL (NO SHOOTINGS)', false],
  ].filter(([t, is]) => armed(seattle(t)) !== is || !seattle(t));
  check('Seattle: gun calls are told from those that say there was no gun', !said.length, said);
  check(
    'Portugal: numbers of the civil protection become words, and medical help none',
    portugal(2101) === 'Fire in a home' && portugal(3199) === 'Fire in the countryside' && !portugal(4331) && !portugal(9999),
  );
  check(
    'fires keep their names, but no numbers of cases and houses',
    fireName('0966 SIXTH STREET') === 'SIXTH STREET fire' &&
      fireName('25 MILE') === '“25 MILE” fire' &&
      fireName('Kona Fire') === 'Kona fire' &&
      fireName('LAC-475138') === '',
  );
  const row = ['a', '1', '2026-12-30T10:00Z', 'Shots Fired', 1, 2, '1 to 99 Main St'],
    calls = (h, name = 'a') =>
      copied({ updated: 0, parts: { a: new Date(Date.now() - h * 36e5).toISOString() }, data: [row, ['b', '2']] }, name),
    [first] = calls(1);
  check(
    'copied calls: only those of one publisher, and the first block keeps its name',
    calls(1).length === 1 &&
      calls(12).length === 1 &&
      block(first.where).where === '1 to 99 Main St' &&
      first.when === Date.UTC(2026, 11, 30, 10),
    first,
  );
  const several = copied({ updated: new Date().toISOString(), data: [[...row, ['Theft', 'Fraud']]] }, 'a', 72);
  check(
    'a copied case with three offences is still one incident',
    several.map(x => [x.id, x.case, x.what].join()).join(' ') === '1,1,Shots Fired 1/1,1,Theft 1/2,1,Fraud',
    several,
  );
  let old = '';
  try {
    calls(25);
  } catch (e) {
    old = e.message;
  }
  check('a copy that nobody has renewed is a fault, and not a quiet day', /able to renew its copy/.test(old), old);
  const part = (area, h, more) => ({ s: { area }, made: h && Date.now() - h * 36e5, ...more }),
    said5 = oldCopies([part('Orlando', 5), part('Rochester', 1), part('Seattle'), part('Rockford', 7, { err: 'x' })]);
  check(
    'a copy that is hours old says so, and that newer calls are missing',
    /^Copies, not live: Orlando \(from 5 h ago\)\. Calls .* missing/.test(said5) && !oldCopies([part('Rochester', 1)]),
    said5,
  );
  const s = SOURCES.find(s => s.id === 'us-warnings'),
    alert = (event, areaDesc, SAME) => ({
      properties: {
        event,
        areaDesc,
        geocode: { SAME },
        sent: '2026-12-20T10:00:00-07:00',
        expires: '2026-12-20T12:00:00-07:00',
        headline: 'Jane Doe',
        description: 'Jane Doe',
      },
    }),
    asked = [],
    rows = await s.ask(
      question(s, {
        lat: 43.6,
        lon: -116.2,
        km: 60,
        days: 1,
        limit: 9,
        get: async u => (
          asked.push(u),
          u.includes('weather.gov')
            ? {
                features: [
                  alert('Law Enforcement Warning', 'Canyon, ID; Ada, ID', ['016027', '016001']),
                  alert('Local Area Emergency', 'Canyon, ID', ['016027']),
                ],
              }
            : {
                features: [
                  { attributes: { GEOID: '16027', INTPTLAT: '+43.62', INTPTLON: '-116.71' } },
                  { attributes: { GEOID: '16001', INTPTLAT: '+43.45', INTPTLON: '-116.24' } },
                ],
              }
        ),
      }),
    );
  check(
    'a warning stands once, in the nearest of its counties, without a word of its text',
    rows.length === 1 &&
      rows[0].lat === 43.45 &&
      rows[0].where === 'Canyon, Idaho; Ada, Idaho' &&
      rows[0].state === 'Over' &&
      !JSON.stringify(rows).includes('Jane'),
    rows,
  );
  check(
    'warnings about missing persons are not even asked for',
    asked.length === 2 && !/Child|Missing|Local|Civil(\+|%20)Emergency/.test(asked[0]),
    asked,
  );
}
/* How they are asked. */
{
  const page = (from, n, more) => ({ features: Array.from({ length: n }, (_, i) => from + i), exceededTransferLimit: more }),
    q = { limit: 9, get: async u => (u.includes('resultOffset=3') ? page(3, 2, false) : page(0, 3, true)) };
  check(
    'a long answer is read page by page',
    (await layer(q, 'https://a.test/0', {})).join() === '0,1,2,3,4' && !q.cut,
    await layer(q, 'https://a.test/0', {}),
  );
  const short = { ...q, limit: 3 };
  await layer(short, 'https://a.test/0', {});
  check('and it is said when more was there than could be shown', short.cut === true);
  const two = {},
    half = await all(two, [Promise.resolve([1]), Promise.reject(new Error('gone'))]);
  check('one part of an answer that is missing does not hide the rest', half.join() === '1' && two.partly === true);
  const none = await all({}, [Promise.reject(new Error('gone'))]).catch(e => e.message);
  check('but nothing at all is a failure', none === 'gone', none);
  const areas = [{ key: 'A1', lat: 1, lon: 2 }];
  check(
    'reports that name an area stand in its middle, and those of other areas are left out',
    placed([{ b: 'A1' }, { b: 'B2' }], areas, r => r.b)
      .map(r => [r.lat, r.lon])
      .join(';') === '1,2',
  );
}

/* ---- the section, with publishers that do not exist ---- */
const FAKE = `
import { all } from './ask.js';
const line = (host, tz) => async ({ lat, lon, km, days, get }) =>
  (await get('https://' + host + '/list?' + new URLSearchParams({ lat, lon, km, days }))).map(x => ({ lat, lon, ...x }));
const S = (id, o) => ({
  id, name: id + ' office', area: id, owner: id, kind: 'crime', lon: -100, reach: 30, tz: 'America/Chicago',
  land: 'CA', terms: ['Open licence', 'https://' + id + '.test/terms'], page: 'https://' + id + '.test/', lag: 5, late: 'about 5 days later',
  ask: line(id + '.test'), ...o,
});
export const SOURCES = [
  S('town', { lat: 40 }),
  S('county', { lat: 40, reach: 20 }),
  S('calls', { lat: 40, kind: 'live', lag: 0, late: 'within minutes, later when busy', whole: true }),
  S('monthly', { lat: 45, lag: 60, late: 'about 2 months later', coarse: 'month' }),
  S('police', { lat: -40, calls: true }),
  S('acts', { lat: -62, holds: 7, terms: ['City of Acts, all rights reserved, for general reference and nothing else', 'https://acts.test/terms'] }),
  S('rounds', { lat: -62, calls: true }),
  S('slow', { lat: -40, kind: 'live', lag: 0, hours: 7, late: 'about 7 hours later' }),
  S('forest', { lat: -45, kind: 'live', lag: 0, late: 'within minutes, later when busy', wide: 25, spot: 9, whole: true }),
  // a list that is renewed at night, one whose answer comes in two parts, and one that knows only of wildfires, by itself in Portugal
  S('nightly', { lat: 5, kind: 'live', lag: 0, hours: 24, daily: true, late: 'up to a day later, each night', whole: true }),
  S('torn', { lat: 7, kind: 'live', lag: 0, late: 'minutes later', whole: true, land: 'US',
    ask: q => all(q, ['left', 'right'].map(h => line(h + '.test')(q))) }),
  S('wood', { lat: 20, kind: 'live', lag: 0, late: 'minutes later', wide: 40, about: 'wildfires', land: 'PT' }),
  S('roads', { lat: -45, kind: 'live', lag: 0, late: 'minutes later', wide: 40, about: 'crashes' }),
  S('halves', { lat: -50, ask: async q => {
    q.cut = true;
    return all(q, ['one', 'two'].map(h => line(h + '.test')(q)));
  } }),
];`;
/* What is kept of a list that starts anew every January; see overNewYear() in js/crime/more.js. */
const LAST = there(Date.now(), TZ).slice(0, 4) - 1,
  KEPT = {
    updated: new Date().toISOString(),
    data: {
      old: {
        from: `${LAST}-10-01T05:00Z`,
        cases: 'GO-',
        kinds: [
          ['Theft', 'Outside', ''],
          ['Robbery', 'House', ''],
        ],
        areas: ['Downtown'],
        spots: [[40, -100, 0]],
        // case 1 at the end of October, case 2 at the end of December
        rows: [
          ['1', 24 * 30, 0, 0],
          ['2', 24 * 90, 1, 0],
        ],
      },
      stale: { from: `${LAST - 1}-10-01T05:00Z`, cases: '', kinds: [], areas: [], spots: [], rows: [] },
    },
  };
/* Some services here never answer. The page gives up on them after a while, and a busy machine can need longer than that to get to the check
   that they are still waited for. So the pages are more patient here. */
const patient = Object.fromEntries(
  [
    ['js/crime/search.js', 'WAIT = 40e3'],
    ['js/crime/live.js', 'PATIENCE = 30e3'],
  ].map(([file, limit]) => {
    const text = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    check('there is a limit to make longer in ' + file, text.includes(limit));
    return [file, text.replace(limit, limit.replace(/[\de]+$/, '600e3'))];
  }),
);
const { base, close } = await serve(
    rel => ({ ...patient, 'js/crime/sources.js': FAKE, 'data/lastyear.json': JSON.stringify(KEPT) })[rel],
  ),
  // all pages of a browser draw their maps in one and the same process, so there are two
  brs = await Promise.all([browser({ maps: true }), browser({ maps: true })]),
  // never midnight sharp, which would be read as a report without a time
  T0 = Math.floor(Date.now() / 6e4) * 6e4 + 17e3,
  crime = (id, what, daysAgo, more = {}) => ({ id, what, when: T0 - daysAgo * DAY - 6e4, where: '100 MAIN ST', ...more }),
  TOWN = [
    crime(1, 'THEFT', 6, { detail: 'BICYCLE', state: 'Open' }),
    crime(2, 'BATTERY', 7, { lat: 40.004 }),
    crime(3, 'NARCOTICS', 20, { lat: 40.002 }),
    crime(4, 'THEFT', 60, { lat: 40.002 }),
    crime(5, 'OVERDOSE', 6),
  ],
  CALLS = [crime('a', 'Fire alarm', 0.01, { where: '6727 Oak Ave', lat: 40.00123 })];
const days = u => +new URL(u).searchParams.get('days'),
  within = (l, u) => l.filter(x => x.when > Date.now() - days(u) * DAY);

let pages = 0;
/* The circle on the map of a phone, and the part of the map that the board leaves free. */
const circles = p => {
  const free = () =>
    p.evaluate(() => {
      if (S.map.isMoving()) return null;
      const box = S.map.getContainer().getBoundingClientRect(),
        // the circle reaches 1 km to every side of the place
        [n, s] = [40.009, 39.991].map(lat => S.map.project([-100, lat]).y + box.top),
        board = document.querySelector('.board .panel').getBoundingClientRect();
      return {
        n,
        s,
        top: box.top,
        free: (document.querySelector('.mapview').dataset.sheet === 'board' ? board.top : box.bottom) - box.top,
      };
    });
  const fits = x => x && x.n > x.top && x.s < x.top + x.free && x.s - x.n > x.free * 0.4,
    /* Waits until the circle fills the part of the map that is free, and gives what was seen last. */
    fitted = async () => {
      let x = null,
        before; // for the report: what was seen when the map last stood still
      await p.evaluate(() => {
        if (!S.flights) S.map.on('movestart', () => S.flights.push([Math.round(performance.now()), S.map.getZoom()]));
        S.flights = [];
      });
      for (let i = 0; i < 200 && !fits(x); i++) {
        await p.waitForTimeout(100);
        x = await free();
        before = x || before;
      }
      if (x) return x;
      // what keeps it moving, and whether pictures are drawn at all
      const now = () =>
        p.evaluate(async () => {
          const m = S.map,
            from = performance.now();
          await Promise.race([new Promise(r => requestAnimationFrame(r)), new Promise(r => setTimeout(r, 5000))]);
          return {
            at: Math.round(from),
            frame: Math.round(performance.now() - from),
            flights: S.flights,
            eases: !!m._easeFrameId,
            hands: Object.keys(m.handlers?._eventsInProgress || {}),
            zoom: m.getZoom(),
            hidden: document.hidden,
          };
        });
      return { moving: true, before, now: await now(), then: await now() };
    };
  return { free, fits, fitted };
};
/* "Happening now" on a phone: whether all of the United States lies between the buttons at the top of the map and the board. */
const allOfUS = p => {
  const at = () =>
    p.evaluate(() => {
      const top = S.map.getContainer().getBoundingClientRect().top,
        y = lat => S.map.project([-95, lat]).y + top;
      return [top + S.covered().top, y(49), y(30), document.querySelector('.board .panel').getBoundingClientRect().top];
    });
  return { at, inSight: () => until(async () => (await at()).every((y, i, l) => !i || y > l[i - 1])) };
};
/* early: runs in the page before the app does */
const start = async (hash, answers, { early, ...opts } = {}) => {
  const asked = [],
    ctx = await context(brs[pages++ % 2], {
      ...opts,
      answers: {
        ...Object.fromEntries(
          Object.entries(answers).map(([k, f]) => [
            k,
            (u, r) => (asked.push(u), typeof f === 'function' ? f(u, r) : within(f, u)),
          ]),
        ),
      },
    });
  if (early) await ctx.addInitScript(early);
  const s = await open(ctx, base, hash);
  await s.p.evaluate(async () => {
    window.S = (await import(new URL('js/map/map.js', document.baseURI).href)).worldView();
  });
  const p = s.p,
    until = (f, arg, ms = 40000 * (SLOW > 1 ? 3 : 1)) =>
      p.waitForFunction(f, arg, { timeout: ms }).then(
        () => true,
        () => false,
      );
  return {
    ctx,
    asked,
    ...s,
    until,
    says: (re, ms) => until(r => new RegExp(r).test(document.querySelector('.crimeboard')?.innerText), re.source, ms),
    head: () => p.locator('.crimesum').innerText(),
    back: name => p.getByRole('group', { name: 'How far back' }).getByRole('button', { name }).click(),
    board: p.locator('.crimeboard'),
    /** The titles in the list, wherever it stands. */
    list: (n = 'Reported crimes') => p.getByRole('region', { name: n, exact: true }).locator('.item .t').allInnerTexts(),
    dots: id => p.evaluate(id => S.data[id]?.n, id),
    drawn: (id, n) => until(([id, n]) => S.data[id]?.n === n, [id, n]),
    /** Lets the page believe that some time has gone by. */
    later: ms =>
      p.evaluate(ms => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + ms;
      }, ms),
  };
};
const HERE = '#/map/crime/40,-100,Testville',
  // the other live lists, for "Happening now"
  QUIET = { 'forest.test': [], 'nightly.test': [], 'left.test': [], 'right.test': [] };

const jobs = [
  /* a search from start to end */
  async () => {
    const t = await start('#/map/crime', { 'town.test': TOWN, 'county.test': [], 'calls.test': CALLS, ...QUIET }),
      { p, board } = t;
    await board.waitFor();
    check('nothing is asked before somebody looks for a place', !t.asked.length && /Type a place/.test(await board.innerText()));
    check(
      'and no zero stands on the map for it',
      !/\b0\b/.test(await p.locator('.strip').innerText()),
      await p.locator('.strip').innerText(),
    );
    /* a list that starts anew every January */
    const over = await p.evaluate(async year => {
      const { overNewYear } = await import(new URL('js/crime/more.js', document.baseURI).href),
        now = [{ id: 'n', case: 'GO-3', what: 'Theft', when: Date.now() }],
        ask = async (name, since, rows = now, lat = 40) => {
          const q = { tz: 'America/Chicago', since: Date.parse(since), box: { s: lat - 0.1, n: lat + 0.1, w: -100.1, e: -99.9 } },
            got = await overNewYear(name, async () => rows)(q);
          return (
            got.map(r => [r.case, r.what, r.where].join(' ')).join() +
            (q.partly ? ' partly' : '') +
            (q.begins ? ' begins ' + new Date(q.begins).toISOString().slice(5, 10) : '')
          );
        };
      return [
        await ask('old', `${year + 1}-01-05`),
        await ask('old', `${year}-12-15`),
        await ask('old', `${year}-10-05`),
        await ask('old', `${year}-10-05`, [{ case: 'GO-2', what: 'Robbery', where: 'x' }]),
        await ask('stale', `${year}-12-15`),
        await ask('nobody', `${year}-12-15`),
        // longer ago than what was kept: with the list emptied, with the old year still in it, and where nothing was kept
        await ask('old', `${year}-08-05`),
        await ask('old', `${year}-08-05`, [
          { case: 'GO-1', what: 'Theft', where: 'x' },
          { case: 'GO-2', what: 'Robbery', where: 'x' },
        ]),
        await ask('old', `${year}-08-05`, [], 50),
      ];
    }, LAST);
    check(
      'a list that starts anew in January goes on with what was kept of the year before, and says when that is missing',
      over.join('|') ===
        [
          'GO-3 Theft ',
          'GO-3 Theft ,GO-2 Robbery Downtown',
          'GO-3 Theft ,GO-1 Theft Downtown,GO-2 Robbery Downtown',
          'GO-2 Robbery x,GO-1 Theft Downtown',
          'GO-3 Theft  partly',
          'GO-3 Theft  partly',
          'GO-3 Theft ,GO-1 Theft Downtown,GO-2 Robbery Downtown begins 10-01',
          'GO-1 Theft x,GO-2 Robbery x',
          ' begins 10-01',
        ].join('|'),
      over,
    );
    await board.getByLabel('City, address or area').fill('40.0, -100.0');
    await board.getByRole('button', { name: 'Search' }).click();
    check(
      'what was found is counted',
      await t.says(/3 reported crimes within 1 km of 40\.0.*from .* to .*\. 1 emergency call in the last 24 hours/),
      await t.head(),
    );
    const said = await board.innerText();
    check(
      'a neighbour with nothing to report is named in one line',
      /they have nothing in this circle: county office\./.test(said) && !/0 reports/.test(said),
      said,
    );
    check('what is left out is said, and it does not show', /1 is left out here/.test(said) && !/overdose/i.test(said), said);
    check(
      'no dots is not called safe, and the page is no emergency service',
      /no dots does not mean safe/.test(said) && /This is no emergency service/.test(said),
      said,
    );
    check(
      'the newest comes first',
      (await t.list()).map(x => x.split(' ')[0]).join() === 'Theft,Battery,Narcotics',
      await t.list(),
    );
    check(
      'live calls have a list of their own',
      (await t.list('Emergency calls')).join() === 'Fire alarm',
      await t.list('Emergency calls'),
    );
    const line = await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').nth(1).innerText();
    check('a line says what, when, how far and where', /^Battery\n\d\d:\d\d, 450 m away, 100 block of Main St$/.test(line), line);
    check(
      'the date stands over the day and not in every line',
      /^\d\d:\d\d, /.test(
        (await p.getByRole('region', { name: 'Emergency calls', exact: true }).locator('.crimeitem .s').first().innerText()) ||
          '',
      ) &&
        /^(Today|Yesterday)$/.test(
          await p.getByRole('region', { name: 'Emergency calls', exact: true }).locator('.crimeday').first().innerText(),
        ),
    );
    check('the dots are on the map, live calls apart', (await t.drawn('crime', 3)) && (await t.drawn('crimelive', 1)));
    check(
      'live calls are drawn as rings',
      await p.evaluate(() => S.map.getPaintProperty('L-crimelive-p', 'circle-opacity') < 0.5),
    );
    check('the circle is on the map', await t.until(() => !!S.map.getSource('crime-ring')));
    check('the address keeps the place', /^#\/map\/crime\/40\.0000,-100\.0000,/.test(await p.evaluate(() => location.hash)));
    const names = await board.getByRole('group', { name: 'Show only one kind' }).getByRole('button').allInnerTexts();
    check(
      'the kinds are counted',
      names.map(x => x.replace(/\s+/g, ' ')).join('; ') ===
        'All 4; Violence and threats 1; Theft, burglary, fraud 1; Drugs and disorder 1; Emergency calls 1',
      names,
    );

    /* one kind */
    await board.getByRole('button', { name: /^Theft, burglary, fraud/ }).click();
    check(
      'one kind can be shown alone',
      (await t.drawn('crime', 1)) && (await t.drawn('crimelive', 0)) && (await t.list()).length === 1,
    );
    check(
      'the button says so',
      (await board.getByRole('button', { name: /^Theft, burglary, fraud/ }).getAttribute('aria-pressed')) === 'true',
    );
    await board.getByRole('button', { name: /^All/ }).click();
    await t.drawn('crime', 3);

    /* by date */
    const heads = () => p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.crimeday').allInnerTexts();
    check('every day has a heading', (await heads()).length === 3 && /^\w+,? \d+ \w+$/.test((await heads())[0]), await heads());
    await board.getByLabel('Order of the list').selectOption('near');
    check(
      'the closest can come first instead',
      (await t.list()).map(x => x.split(' ')[0]).join() === 'Theft,Narcotics,Battery' && !(await heads()).length,
      await t.list(),
    );
    check(
      'without headings the date is in the line',
      /^Theft.*\n\d+ \w+ \d{4}, \d\d:\d\d, /.test(
        await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().innerText(),
      ),
    );
    await board.getByLabel('Order of the list').selectOption('new');

    /* the details of one */
    await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().click();
    await t.until(() => document.querySelector('.seltitle'));
    const sel = await p.locator('.side.r .panel').first().innerText();
    check(
      'one report tells what, when, where, the outcome and who published it',
      /Theft/.test(sel) &&
        /Bicycle/.test(sel) &&
        /on the clock there/.test(sel) &&
        /100 block of Main St/.test(sel) &&
        /Outcome\s+Open/.test(sel) &&
        /Published\s+The newest here is from \d+ \w+ \d{4}, 6 days ago/.test(sel) &&
        /town office/.test(sel) &&
        /not a conviction/.test(sel),
      sel,
    );
    check('with a link to the data set', (await p.locator('.side.r a[href="https://town.test/"]').count()) === 1);

    /* the exact address of a call never shows */
    await p.getByRole('region', { name: 'Emergency calls', exact: true }).locator('.item').first().click();
    await t.until(() => /Fire alarm/.test(document.querySelector('.seltitle')?.innerText));
    const all = await p.innerText('body'),
      at = await p.evaluate(() => S.data.crimelive.rows[0].lat);
    check('house numbers are left out', /6700 block of Oak Ave/.test(all) && !/6727/.test(all));
    check('and the dot is not at the house either', at === 40.001, at);

    /* radius and time */
    await board.getByLabel('How far around').selectOption('5');
    await t.back('90 days');
    check('a longer time finds more', await t.says(/4 reported crimes within 5 km/), await t.head());
    const last = new URL(t.asked.findLast(u => u.includes('town.test'))).searchParams;
    check(
      'the publisher is asked for that circle and a little around it, and for as much longer as it is late',
      last.get('km') === '5.1' && last.get('days') === '95',
      String(last),
    );
    await p.evaluate(() => (location.hash = '#/map/world'));
    await t.until(() => S.module === 'world');
    check(
      'dots, circle and list leave with the section',
      (await t.until(() => !S.map.getSource('crime-ring') && !S.map.getSource('L-crime') && !S.data.crime)) &&
        !(await p.getByRole('region', { name: 'Reported crimes' }).count()),
    );
    check('crimes are not among the layers of the world', !/Reported crimes/.test(await p.locator('.side.l').innerText()));
    await p.evaluate(() => (location.hash = '#/map/crime'));
    check('and come back with it', (await t.says(/4 reported crimes within 5 km/)) && (await t.drawn('crime', 4)));
    /* the whole continent, and back to the place */
    const zoomed = f => t.until(f);
    await p.getByRole('tab', { name: 'Happening now' }).click();
    await zoomed(() => S.map.getZoom() < 4 && !S.map.isMoving());
    await p.getByRole('tab', { name: 'Near a place' }).click();
    check(
      'back from what is happening everywhere, the map goes back to the circle that the list is about',
      (await t.says(/4 reported crimes within 5 km/)) &&
        (await zoomed(() => {
          const c = S.map.getCenter();
          return S.map.getZoom() > 9 && Math.abs(c.lat - 40) < 0.02 && Math.abs(c.lng + 100) < 0.02 && !S.map.isMoving();
        })),
      await p.evaluate(() => [S.map.getZoom(), String(S.map.getCenter())]),
    );
    check('no errors while searching', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* many at one point, and texts that try to be more than text */
  async () => {
    const many = Array.from({ length: 90 }, (_, i) =>
        crime(i, i ? 'THEFT ' + i : '<img src=x onerror=window.bad=1>', 6 + i / 100),
      ),
      t = await start('#/map/crime/40.01,-100,Testville', { 'town.test': many, 'county.test': [], 'calls.test': [] }), // beside the dots of the areas
      { p } = t;
    check('many reports at one point are all counted', await t.says(/90 reported crimes/), await t.head());
    await t.drawn('crime', 90);
    const spots = await p.evaluate(() => new Set(Array.from(S.data.crime.lat, (y, i) => y + ',' + S.data.crime.lon[i])).size);
    check('each has a dot of its own', spots === 90, spots);
    await p.evaluate(() => S.map.jumpTo({ center: [-100, 40.01], zoom: 17, pitch: 0 }));
    await t.until(() => S.map.queryRenderedFeatures({ layers: ['L-crime-p'] }).length > 0);
    const at = await p.evaluate(() => {
      const { x, y } = S.map.project([-100, 40.01]),
        r = S.map.getCanvas().getBoundingClientRect();
      return [r.left + x, r.top + y];
    });
    await p.mouse.click(...at);
    await t.until(() => document.querySelector('.atspot'));
    const more = await p.locator('.atspot .item').count();
    check(
      'all of them can be reached from one dot',
      /89 more at this spot/.test(await p.locator('.side.r').innerText()) && more === 89,
      more,
    );
    await p.locator('.atspot .item').last().click();
    check(
      'and opened from there',
      (await p.locator('.atspot .item').count()) === 89 && !!(await p.locator('.seltitle').innerText()),
    );
    const shown = await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').count();
    await p.getByRole('button', { name: /^Show more/ }).click();
    const then = await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').count();
    check('the list grows on demand', shown === 40 && then === 90, [shown, then]);
    check(
      'markup from a publisher stays text',
      (await p.evaluate(() => window.bad)) === undefined && (await t.list()).some(x => x.includes('<img')),
    );
    await t.ctx.close();
  },

  /* quick ones first, a source that fails, and a new search */
  async () => {
    let town = 503,
      free;
    const wait = new Promise(r => (free = r)),
      stopped = [],
      t = await start(HERE, {
        'town.test': u => (town === 503 ? { status: 503, body: '' } : within(TOWN, u)),
        'county.test': async u => (u.includes('lat=40&') ? (await wait, [crime(9, 'ARSON', 6)]) : []),
        'calls.test': [],
        'monthly.test': [],
      }),
      { p, board } = t;
    p.on('requestfailed', r => stopped.push(r.url()));
    check(
      'a source that fails is named, and is not called zero crimes',
      (await t.says(/town office did not answer/)) && !/No reported crimes/.test(await t.head()),
      await t.head(),
    );
    check(
      'it says that something is missing',
      /town office: The source has a fault.*missing here/.test(await board.innerText()),
      await board.innerText(),
    );
    check('whoever is still to answer is named', /Still waiting for county office/.test(await t.head()), await t.head());
    town = 200;
    await board.getByRole('button', { name: 'Try again: town office' }).click();
    check(
      'Try again works, and quick answers do not wait for slow ones',
      (await t.says(/3 reported crimes[\s\S]*Still waiting for county office/)) && (await t.drawn('crime', 3)),
      await t.head(),
    );
    // another place, before the slow one has answered
    await board.getByLabel('City, address or area').fill('45.0, -100.0');
    t.asked.length = 0;
    await board.getByRole('button', { name: 'Search' }).click();
    check('a new search stops what was under way', await until(() => stopped.some(u => u.includes('county.test'))), stopped);
    free();
    check(
      'only the publishers of the new place are asked',
      (await until(() => t.asked.length > 0)) && t.asked.every(u => u.includes('monthly.test')),
      t.asked,
    );
    check(
      'and the old answer does not turn up',
      (await t.says(/No reported crimes within 1 km of 45/)) &&
        (await t.drawn('crime', 0)) &&
        !/Arson/i.test(await p.innerText('body')),
      await t.head(),
    );
    check('no errors while sources fail', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* what is there already is not asked for again; days, hours, words, a table, and a case */
  async () => {
    const many = [
      ...Array.from({ length: 24 }, (_, i) =>
        crime('n' + i, i % 2 ? 'THEFT' : 'BATTERY', 6 + (i % 4), { detail: i ? '' : 'Red kayak' }),
      ),
      // two a day, 31 to 53 days ago
      ...Array.from({ length: 46 }, (_, i) => crime('o' + i, 'THEFT', 31 + (i % 23))),
      crime('day', 'ARSON', 8, { when: moment(there(T0 - 8 * DAY, TZ).slice(0, 10), TZ) }),
      crime('edge', 'ARSON', 7, { lat: 40.0093 }), // 1.03 km away
      crime('far', 'ARSON', 7, { lat: 40.03 }),
    ];
    let begins = 400; // days that the list goes back
    const t = await start(HERE, {
        'town.test': u => within(many, u).filter(r => r.when > T0 - begins * DAY),
        'county.test': [],
        'calls.test': [
          crime('c1', 'Alarm', 0.01, { lat: 40.004 }),
          crime('c2', 'Crash', 0.2, { lat: 40.001 }),
          crime('c3', 'Crash', 0.2, { lat: 40.001 }),
        ],
      }),
      { p, board } = t,
      town = () => t.asked.filter(u => u.includes('town.test')).length,
      list = p.getByRole('region', { name: 'Reported crimes', exact: true });
    await t.says(/25 reported crimes within 1 km/);
    check(
      'two calls about one thing are one line',
      await until(async () => (await t.list('Emergency calls')).join() === 'Alarm,Crash'),
      await t.list('Emergency calls'),
    );
    check(
      'and it says how many there were',
      /, 2 calls$/.test(
        await p.getByRole('region', { name: 'Emergency calls', exact: true }).locator('.item').nth(1).innerText(),
      ),
    );
    await board.getByLabel('Order of the list').selectOption('near');
    check(
      'closest first holds for the calls too',
      (await t.list('Emergency calls')).join() === 'Crash,Alarm',
      await t.list('Emergency calls'),
    );
    await board.getByLabel('Order of the list').selectOption('new');

    /* a smaller question */
    const asked = town();
    await t.back('7 days');
    check('a shorter time is taken from what is there', (await t.says(/\b6 reported crimes within 1 km/)) && town() === asked, [
      await t.head(),
      t.asked,
    ]);
    await board.getByLabel('How far around').selectOption('0.5');
    check('and so is a smaller circle', (await t.says(/6 reported crimes within 500 m/)) && town() === asked, [
      await t.head(),
      t.asked,
    ]);
    await board.getByLabel('How far around').selectOption('1');
    await t.back('30 days');
    check('back at the longer time everything is there again', await t.says(/25 reported crimes within 1 km/), await t.head());
    const before = town();
    await board.getByLabel('How far around').selectOption('5');
    check('a larger circle is asked for', (await t.says(/27 reported crimes within 5 km/)) && town() === before + 1, [
      await t.head(),
      t.asked,
    ]);
    await board.getByLabel('How far around').selectOption('1');
    check(
      'and a smaller one is part of it',
      (await t.says(/25 reported crimes within 1 km/)) && town() === before + 1,
      await t.head(),
    );
    await board.getByLabel('How far around').selectOption('5');
    check(
      'back at the larger circle all of it is there again, and not only what lay in the small one',
      (await t.says(/27 reported crimes within 5 km/)) && (await t.drawn('crime', 27)) && town() === before + 1,
      [await t.head(), town() - before],
    );
    await board.getByLabel('How far around').selectOption('1');
    await t.drawn('crime', 25);

    /* days and hours */
    const days = board.getByRole('group', { name: 'Reports per day' }),
      hours = board.getByRole('group', { name: 'By hour of the day' });
    check(
      'every day and every hour has a bar',
      (await days.getByRole('button').count()) >= 10 && (await hours.getByRole('button').count()) === 24,
      await days.getByRole('button').count(),
    );
    check(
      'a report without a time is not put at an hour',
      await t.says(/1 report has no time of day and is missing in the picture of the hours/),
    );
    await days
      .getByRole('button', { name: /: 6 reports$/ })
      .first()
      .click();
    check(
      'a bar shows only the reports of its day',
      (await t.drawn('crime', 6)) && (await t.list()).length === 6,
      await t.list(),
    );
    check('it says how many of all that are', await t.says(/6 of 27/), await board.innerText());
    check(
      'the pressed bar keeps the keyboard',
      await p.evaluate(() => document.activeElement.closest('.crimebars') && document.activeElement.ariaPressed === 'true'),
    );
    await board.getByRole('button', { name: /^Show all again, not only/ }).click();
    check('and can be taken back', await t.drawn('crime', 25));
    await board.getByLabel('Show only reports with this word').fill('kayak');
    check('a word finds its reports', (await t.drawn('crime', 1)) && /Red kayak/.test((await t.list()).join()), await t.list());
    await board.getByLabel('Show only reports with this word').fill('zebra');
    check(
      'a word that is nowhere says so',
      (await t.drawn('crime', 0)) && /Nothing here fits what you chose/.test(await p.innerText('body')),
    );
    await board.getByLabel('Show only reports with this word').fill('');
    await t.drawn('crime', 25);

    /* more or less than before */
    await board.getByRole('button', { name: 'Compare with the 30 days before' }).click();
    check(
      'the days before are counted over the same time',
      await t.says(/25 in the 24 days up to the newest report, 46 in the 24 days before\. That is 46% fewer/),
      await board.locator('.crimetrend').innerText(),
    );

    /* a table */
    const [file] = await Promise.all([
        p.waitForEvent('download'),
        board.getByRole('button', { name: 'Save as a table' }).click(),
      ]),
      text = readFileSync(await file.path(), 'utf8')
        .trim()
        .split('\r\n'),
      cells = text.find(l => /Red kayak/.test(l)) || '';
    check(
      'the list can be saved as a table',
      /^reports-Testville-\d{4}-\d\d-\d\d\.csv$/.test(file.suggestedFilename()) &&
        text.length === 28 &&
        /^\ufeff?"Date","Time","Clock"/.test(text[0]) &&
        /^"\d{4}-\d\d-\d\d","\d\d:\d\d","America\/Chicago","Reported crime"/.test(cells) &&
        /"town office","https:\/\/town\.test\/","Open licence"$/.test(cells) &&
        !/6727/.test(text.join()),
      [file.suggestedFilename(), text.length, text[0], cells],
    );

    /* into a case */
    await list
      .getByRole('button', { name: /^Save to case: / })
      .first()
      .click();
    check(
      'a report goes into the case from the list',
      await t.until(() => /Saved/.test(document.querySelector('section[aria-label="Reported crimes"] .acts').innerText)),
      await list.locator('.acts').first().innerText(),
    );
    const kept = await p.evaluate(async () => {
      const { M, sources } = await import(new URL('js/inv/model.js', document.baseURI).href);
      return M.c.nodes.map(n => [n.label, sources(n), n.lat, n.lon, n.url].join(' | ')).join();
    });
    check('with its place, its source and the link', /town office \| 40(\.\d+)? \| -100/.test(kept), kept);
    const note = await p.evaluate(async () => {
      const { M } = await import(new URL('js/inv/model.js', document.baseURI).href);
      return [M.c.nodes[0].note, M.c.nodes[0].facts.Date, M.c.nodes[0].at];
    });
    check(
      'its note has the time on the clock there and says so, and its date the same moment in world time',
      /, \d+ \w+ \d{4}, \d\d:\d\d there\. /.test(note[0]) &&
        !/UTC/.test(note[0]) &&
        note[0].includes(dated({ when: Date.parse(note[1].replace(' UTC', 'Z').replace(' ', 'T')) }, TZ) + ' there'),
      note,
    );

    /* another place, whose list begins in the middle of the time before */
    begins = 34;
    await board.getByLabel('City, address or area').fill('40.0005, -100.0');
    await board.getByRole('button', { name: 'Search' }).click();
    check(
      'from a little further north one more lies within the circle',
      await t.says(/26 reported crimes within 1 km of 40\.0005/),
      await t.head(),
    );
    const compares = board.getByRole('button', { name: 'Compare with the 30 days before' });
    check('a comparison does not stay when the place is another', await until(() => compares.isEnabled()));
    await compares.click();
    check(
      'a list that does not go back far enough is not compared, and no rise is made up',
      await t.says(/nothing that could be compared\. Not compared: town office, because that list does not go back far enough/),
      await board.locator('.crimetrend').innerText(),
    );
    check('no errors with the pictures', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* publishers that are late, and quiet places */
  async () => {
    let quiet = false;
    const t = await start(HERE, {
        'town.test': u =>
          quiet
            ? within([crime(7, 'THEFT', 200)], u)
            : within([crime(1, 'THEFT', 5.2), crime(2, 'BATTERY', 5.4), crime(3, 'ARSON', 6.6)], u),
        'county.test': [],
        'calls.test': [],
        'monthly.test': u =>
          days(u) > 60
            ? []
            : [1, 2].map(i => ({ id: i, what: 'Burglary', when: Date.UTC(2026, 9, 1, 12), where: 'On or near High Street' })),
      }),
      { board } = t;
    await t.says(/3 reported crimes/);
    await t.back('24 hours');
    check(
      'who asks for the last 24 hours gets nothing older, and is told why the list is empty',
      (await t.says(
        /No reported crimes from the last 24 hours are out yet within 1 km[\s\S]*town office publishes its reports with a delay: the newest here is from \d+ \w+ \d{4}, 5 days ago/,
      )) &&
        (await t.until(() => /Reported crimes\s+none out yet/.test(document.querySelector('.strip').innerText))) &&
        !(await t.list()).length,
      await board.innerText(),
    );
    const newest = board.getByRole('button', { name: 'Show the newest there is' });
    await newest.click();
    check(
      'the newest there is comes with one press, and is called old',
      (await t.says(
        /2 reported crimes[\s\S]*Nothing from the last 24 hours is out yet, because town office publishes its reports with a delay/,
      )) &&
        (await t.drawn('crime', 2)) &&
        !(await newest.count()),
      await board.innerText(),
    );
    quiet = true;
    await t.later(11 * 6e4); // what came ten minutes ago is asked for again
    await t.back('7 days');
    check(
      'a place where nothing happened says so',
      await t.says(/town office has nothing from the last 7 days inside this circle/),
      await board.innerText(),
    );
    await newest.click();
    check(
      'and shows the last there was',
      await t.says(/town office has nothing from the last 7 days inside this circle. Shown are its newest reports/),
      await board.innerText(),
    );
    await board.getByLabel('City, address or area').fill('45.0, -100.0');
    await board.getByRole('button', { name: 'Search' }).click();
    check(
      'a list that comes out once a month is not taken for the last week either',
      (await t.says(/monthly office publishes its reports with a delay: the newest here is of October 2026/)) &&
        !(await t.list()).length,
      await board.innerText(),
    );
    await t.back('30 days');
    check(
      'months are called months',
      await t.says(/2 reported crimes[\s\S]*all from October 2026[\s\S]*once a month, about 2 months late/),
      await board.innerText(),
    );
    await t.p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().click();
    check(
      'and no day is made up',
      await t.until(() => /October 2026\. Only the month is published/.test(document.querySelector('.side.r').innerText)),
    );
    await t.ctx.close();
  },

  /* calls to the police, calls that come late, places where little happens, and half an answer */
  async () => {
    const t = await start('#/map/crime/-40,-100,Calltown', {
        'police.test': [crime(1, 'NOISE COMPLAINT', 6, { lat: -40 }), crime(2, 'FIGHT', 7, { lat: -40 })],
        'slow.test': [crime(3, 'Alarm', 0.4, { lat: -40 }), crime(4, 'Crash', 1.5, { lat: -40 })],
        'forest.test': [crime(5, 'Grass fire', 0.1, { lat: -45.1 })],
        'roads.test': [crime(6, 'Crash', 0.2, { lat: -45.3 }), crime(7, 'Crash', 0.3, { lat: -45.3 })],
        'one.test': [crime(6, 'THEFT', 6, { lat: -50 })],
        'two.test': () => ({ status: 503, body: '' }),
        'acts.test': [crime(7, 'THEFT', 6, { lat: -62 }), crime(8, 'THEFT', 7, { lat: -62 })],
        'rounds.test': [crime(9, 'FIGHT', 6, { lat: -62 })],
      }),
      { p, board } = t,
      go = async at => {
        await board.getByLabel('City, address or area').fill(at);
        await board.getByRole('button', { name: 'Search' }).click();
      },
      details = () => p.locator('.side.r .panel').first().innerText();
    check(
      'calls to the police are not called crimes',
      await t.says(/2 calls to the police within 1 km of Calltown/),
      await board.innerText(),
    );
    check(
      'calls that come in hours late are not called the latest, and it says how late they are',
      (await t.until(() => /Calls of the last two days/.test(document.querySelector('.side.r').innerText))) &&
        /slow office publishes its calls about 7 hours later/.test(await p.innerText('.side.r')) &&
        !/Latest|looked up at/.test(await p.innerText('.side.r')) &&
        /2 emergency calls in the last 48 hours/.test(await t.head()),
      [await t.head(), await p.innerText('.side.r')],
    );
    await t.drawn('crime', 2); // the map may still be on its way
    await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().click();
    await t.until(() => document.querySelector('.seltitle'));
    check('a call opens as a call', /A call to the police, not a confirmed crime/.test(await details()), await details());
    await go('-45.0, -100.0');
    check(
      'where little happens, a wider circle is asked for and named',
      (await t.says(
        // and another circle has a sentence of its own, or 3 calls would seem to lie within 40 km, with most of the 40 km never asked about
        /1 emergency call in the last 24 hours within 25 km\. 2 reports about crashes in the last 24 hours within 40 km/,
      )) && /No list of reported crimes is known for this place, only emergency calls/.test(await board.innerText()),
      await board.innerText(),
    );
    await p.getByRole('region', { name: 'Emergency calls', exact: true }).locator('.item').first().click();
    await t.until(() => /Grass fire/.test(document.querySelector('.seltitle')?.innerText));
    check('a dot that stands for an area says so', /middle of a larger area/.test(await details()), await details());
    check(
      'and “Go closer” shows that area, not a street in it',
      (await p.evaluate(() => S.sel.zoomTo)) === 9,
      await p.evaluate(() => S.sel.zoomTo),
    );
    await go('-50.0, -100.0');
    check(
      'half an answer is shown and called half',
      await t.says(
        /1 reported crime [\s\S]*halves office: a part of its answer did not arrive[\s\S]*halves office has more than this/,
      ),
      await board.innerText(),
    );
    await go('-62.0, -100.0');
    check(
      'where there are both, crimes and calls are counted apart',
      await t.says(/2 reported crimes and 1 call to the police within/),
      await t.head(),
    );
    check(
      'a list that goes back less far than asked says so',
      await t.says(/The list of acts office goes back only 7 days, so this is not all of the 30 days/),
      await board.innerText(),
    );
    check('no errors with calls', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* no data is not no crime */
  async () => {
    const t = await start('#/map/crime/48.85,2.35,Paris', {
        'town.test': TOWN,
        'county.test': [],
        'calls.test': [],
        'monthly.test': [],
        'wood.test': [],
      }),
      { p, board } = t;
    check(
      'a place without open data says that this is no sign of safety',
      await t.says(/This page knows no official open data about crimes for Paris[\s\S]*no sign of a safe place/),
      await board.innerText(),
    );
    check(
      'nobody is asked about it, and the map shows no zero',
      (await t.until(() => /Reported crimes\s+no data/.test(document.querySelector('.strip')?.innerText))) && !t.asked.length,
      [t.asked, await p.locator('.strip').innerText()],
    );
    const next = await board.locator('.crimesay .btn').allInnerTexts();
    check('the nearest places with data are offered', next.length === 3 && /^monthly\s*[\d,]+ km$/.test(next[0]), next);
    await board.getByRole('button', { name: /^town/ }).click();
    check('and open with one press', await t.says(/3 reported crimes within 1 km of town/), await t.head());
    check(
      'a neighbour that was not called is not taken for a quiet place',
      (await t.until(() => /nothing in this circle:.*calls office/.test(document.querySelector('.crimeboard').innerText))) &&
        !/No emergency calls/.test(await t.head()),
      await board.innerText(),
    );
    /* the list of them all */
    await p.getByRole('tab', { name: 'Covered places' }).click();
    await p.getByRole('table', { name: 'Places with open data' }).waitFor();
    check('there is a list of every place with data', (await p.locator('.board tbody tr').count()) === 14);
    const many = /(\d+) places in 3 countries, with 14 lists/.exec(await board.innerText());
    check(
      'the number of places is the one on the map, and that of the lists stands beside it',
      !!many && (await t.until(n => S.data.crimeareas?.n === n, +many[1])),
      [await board.innerText(), await t.dots('crimeareas')],
    );
    const closer = await p.evaluate(async () => {
      const { nearness } = await import(new URL('js/map/layers.js', document.baseURI).href),
        d = S.data.crimeareas;
      return Array.from({ length: d.n }, (_, i) => [d.get(i).title, nearness('crimeareas', d, i)]);
    });
    check(
      '“Go closer” on the dot of a place shows all that its lists reach, and no street',
      closer.every(x => x[1] >= 0 && x[1] <= 11) && Math.min(...closer.map(x => x[1])) < 9.5,
      closer,
    );
    await board.getByLabel('Find a covered place').fill('portugal');
    check(
      'a place can be looked for by its country',
      (await t.says(/1 list found/)) && /wood/.test(await p.locator('.board tbody').innerText()),
      await board.innerText(),
    );
    await board.getByLabel('Find a covered place').fill('');
    check('and then all are there again', await t.until(() => document.querySelectorAll('.board tbody tr').length === 14));
    await p.locator('.board tbody tr', { hasText: 'monthly office' }).click();
    check('a place in it can be opened', await t.says(/within 1 km of monthly/), await board.innerText());
    /* a whole country */
    await board.getByLabel('City, address or area').fill('Canada');
    await board.getByRole('button', { name: 'Search' }).click();
    check('a whole country asks for a city', await t.says(/Canada is a whole country/), await board.innerText());
    const inCanada = await board.locator('.col .btn').allInnerTexts();
    check(
      'and names the places with data in that country, by its code and not by a square around it',
      inCanada.some(x => /^town/.test(x)) && !inCanada.some(x => /torn|wood/.test(x)),
      inCanada,
    );
    check(
      'an address that makes no sense is left alone',
      await (async () => {
        await p.evaluate(() => (location.hash = '#/map/crime/nonsense'));
        return t.says(/Canada is a whole country/);
      })(),
    );
    await board.getByLabel('City, address or area').fill('Portugal');
    await board.getByRole('button', { name: 'Search' }).click();
    check(
      'a country with only a list of wildfires says that this is all',
      (await t.says(/No open data about crimes in Portugal is known[\s\S]*Lists that know only of wildfires:\s+wood/)) &&
        (await board.locator('.col .btn').count()) === 1,
      await board.innerText(),
    );
    /* two places of one name */
    await board.getByLabel('City, address or area').fill('Ottawa');
    await board.getByRole('button', { name: 'Search' }).click();
    const twin = board.getByRole('button', { name: /^Ottawa: did you mean Illinois/ });
    await twin.waitFor();
    const under = await board.evaluate(el => {
      const r = el.querySelector('.twins').getBoundingClientRect();
      return [...el.querySelectorAll('button, select')]
        .filter(b => !b.closest('.twins'))
        .filter(b => {
          const q = b.getBoundingClientRect();
          return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
        })
        .map(b => b.textContent);
    });
    check('the other place of the same name is offered without covering a button', !under.length, under);
    await t.back('90 days');
    check(
      'so the days can be pressed at once, and the offer stays',
      (await board.getByRole('button', { name: '90 days' }).getAttribute('aria-pressed')) === 'true' && (await twin.isVisible()),
    );
    await t.back('30 days');
    await twin.click();
    await board.locator('.sugg button').first().click();
    check(
      'and the other one is a press away',
      (await until(async () => /41\.3\d+,-88\.8/.test(await p.evaluate(() => location.hash)))) && !(await twin.count()),
      await p.evaluate(() => location.hash),
    );
    await board.getByLabel('City, address or area').fill('Portugal');
    await board.getByRole('button', { name: 'Search' }).click();
    await t.says(/No open data about crimes in Portugal is known/);
    /* a list of wildfires is no list of emergency calls */
    await board.locator('.col .btn').click();
    check(
      'where only a list of wildfires reaches, nobody reads that there were no emergency calls',
      (await t.says(
        /knows no official open data about crimes for wood\. There is only this: Nothing about wildfires in the last 24 hours within 40 km/,
      )) &&
        /no sign of a safe place/.test(await board.innerText()) &&
        !/emergency calls in the last|No emergency calls/i.test(await t.head()) &&
        (await t.until(() => /Emergency calls\s+no data/.test(document.querySelector('.strip').innerText))),
      [await board.innerText(), await p.locator('.strip').innerText()],
    );
    const instead = await board.locator('.col .btn').allInnerTexts();
    check('and it is not offered as a place with open data', !instead.some(x => /^wood/.test(x)), instead);
    check('no errors without data', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* what is happening now, everywhere */
  async () => {
    let n = 0;
    const t = await start('#/map/crime', {
        'town.test': TOWN,
        'county.test': [],
        'calls.test': () => (n++, [crime('a', 'Shots fired', 0.02), crime('b', 'House fire', 0.1), crime('c', 'Crash', 0.9)]),
        'nightly.test': [],
        'left.test': [],
        'right.test': [],
        'forest.test': () =>
          n < 3 ? { status: 503, body: '' } : [crime('d', 'Grass fire', 0.01, { lat: -45.1 }), crime('e', 'Fire', 3)],
      }),
      { p, board } = t,
      list = () => t.list('Happening now');
    await board.getByRole('button', { name: /what is happening now/ }).click();
    check(
      'the calls of every live service come without naming a place',
      (await t.says(
        /3 emergency calls in the last 24 hours from 1 service\. 1 about guns or weapons, 1 about fires or smoke\./,
      )) && t.asked.every(u => /calls|forest|nightly|left|right/.test(u)),
      [await t.head(), t.asked],
    );
    check('newest first', (await list()).join() === 'Shots fired,House fire,Crash', await list());
    const first = await p.getByRole('region', { name: 'Happening now', exact: true }).locator('.item').first().innerText();
    check(
      'a call says how long ago it was and what the clock showed there',
      /\n\d+ min ago, \d\d:\d\d there, calls, 100 block of/.test(first),
      first,
    );
    const seen = part =>
      p.evaluate(part => {
        // around the town only: the corners of the screen lie beside the globe
        const { x, y } = S.map.project([-100, 40]),
          id = 'L-crimelive-' + part;
        return S.map.getLayer(id)
          ? S.map.queryRenderedFeatures([[x - 30, y - 30], [x + 30, y + 30]], { layers: [id] }).map(f => f.properties.point_count || 1) // prettier-ignore
          : [];
      }, part);
    check(
      'from far away the calls of a town are one group with their number',
      await until(async () => (await seen('c')).includes(3) && (await seen('n')).includes(3) && !(await seen('p')).length),
      [await seen('c'), await seen('n'), await seen('p')],
    );
    await p.evaluate(() => S.map.jumpTo({ center: [-100, 40], zoom: 12 }));
    check(
      'from close by each of them is a ring again',
      await until(async () => !(await seen('c')).length && (await seen('p')).length >= 3),
      [await seen('c'), await seen('p')],
    );
    check('a service that fails is named', /forest office: .*Its calls are missing here/.test(await board.innerText()));
    check(
      'they are rings on the map, and nothing covers them',
      (await t.drawn('crimelive', 3)) && (await t.drawn('crimeareas', 0)),
    );
    check('the address says so', (await p.evaluate(() => location.hash)) === '#/map/crime/now');
    await t.back('Last hour');
    check(
      'the last hour holds only that',
      await t.until(() => document.querySelectorAll('.crimelist .item, .side.r .crimeitem').length === 1),
    );
    await t.back('24 hours');
    await board.getByRole('button', { name: /^Guns and weapons/ }).click();
    check('guns can be shown alone', (await t.drawn('crimelive', 1)) && (await list()).join() === 'Shots fired', await list());
    await board.getByRole('button', { name: /^All/ }).click();
    n = 3;
    await board.getByRole('button', { name: 'Try again: forest office' }).click();
    check(
      'it can be asked again, and what is older than a day stays out',
      (await t.says(/4 emergency calls in the last 24 hours from 2 services/)) && (await list())[0] === 'Grass fire',
      await t.head(),
    );
    await t.drawn('crimelive', 4);
    await p.getByRole('region', { name: 'Happening now', exact: true }).locator('.item').nth(1).click();
    await t.until(() => /Shots fired/.test(document.querySelector('.seltitle')?.innerText));
    const sel = await p.locator('.side.r .panel').first().innerText();
    check('a call opens with its area', /Area\s+calls/.test(sel) && !/Distance/.test(sel), sel);
    await p.getByRole('tab', { name: 'Near a place' }).click();
    check(
      'back at a place nothing of it stays',
      (await t.says(/Type a place/)) &&
        (await t.drawn('crimelive', 0)) &&
        !(await list()).length &&
        (await p.evaluate(() => location.hash)) === '#/map/crime',
    );
    check('no errors in the live list', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* several lists that fail are one line, and the list itself comes first */
  async () => {
    let ok = false;
    const t = await start(
        '#/map/crime/now',
        {
          'calls.test': [crime('a', 'House fire', 0.02)],
          'nightly.test': () => (ok ? [] : { status: 503, body: '' }),
          'left.test': [],
          'right.test': [],
          'forest.test': () => (ok ? [crime('d', 'Grass fire', 0.01, { lat: -45.1 })] : { status: 503, body: '' }),
        },
        { ...phone, viewport: { width: 390, height: 844 } },
      ),
      { board } = t;
    check(
      'several lists that fail are one line with their names',
      (await t.says(/2 of 4 services did not answer \((forest, nightly|nightly, forest)\)\. Something is missing here/)) &&
        (await board.locator('.err').count()) === 1,
      await board.innerText(),
    );
    const order = await board.evaluate(el =>
      ['.crimekinds', '.err', '.crimeitem'].map(q => el.querySelector(q).getBoundingClientRect().top),
    );
    check(
      'the kinds stand above it, and the calls right below',
      order[0] < order[1] && order[1] < order[2] && order[2] - order[0] < 330,
      order,
    );
    ok = true;
    await board.getByRole('button', { name: /^Try again: (forest|nightly) office, / }).click();
    check(
      'one press asks all of them again',
      (await t.says(/2 emergency calls/)) && !(await board.locator('.err').count()),
      await board.innerText(),
    );
    await t.p.getByRole('tab', { name: 'Covered places' }).click();
    check(
      'the covered places take the place of the calls on the map',
      (await t.drawn('crimelive', 0)) && (await t.until(() => S.data.crimeareas?.n > 5)),
    );
    check(
      'on a phone every covered place is a card with its links in sight',
      (await t.says(/Canada, \d+ lists/)) &&
        !(await board.getByRole('table').count()) &&
        (await board
          .locator('.crimeplaces a')
          .evaluateAll(
            l =>
              l.length >= 26 &&
              l.every(a => a.getBoundingClientRect().right <= innerWidth && a.getBoundingClientRect().height >= 39.5),
          )),
      await board.innerText(),
    );
    const words = await board.locator('.crimeplaces a').evaluateAll(l =>
      l
        .filter(a => {
          const r = document.createRange(),
            box = a.getBoundingClientRect();
          r.selectNodeContents(a);
          const said = r.getBoundingClientRect();
          return said.left < box.left || said.right > box.right || said.top < box.top || said.bottom > box.bottom;
        })
        .map(a => a.innerText),
    );
    check('long names of a licence stay inside their button', !words.length, words);
    await board.getByRole('button', { name: /^town/ }).click();
    check('and opens with a press', await t.says(/within 1 km of town/), await board.innerText());
    check('no errors with failing lists', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* what the live list says about itself: half an answer, old lists, slow services */
  async () => {
    let free,
      half = 503;
    const slow = () => new Promise(r => (free = () => r([crime('s', 'Crash', 0.02)]))),
      t = await start('#/map/crime/now', {
        'calls.test': slow,
        'forest.test': [],
        'nightly.test': [crime('n', 'Rescue', 0.5, { lat: 5 }), crime('m', 'Assault', 0.6, { lat: 5 })],
        'left.test': [crime('l', 'Shots fired', 0.01, { lat: 7 })],
        'right.test': () => (half === 503 ? { status: 503, body: '' } : [crime('r', 'Robbery', 0.02, { lat: 7 })]),
      }),
      { p, board } = t;
    check(
      'half an answer is called half',
      await t.says(/torn office: a part of its answer did not arrive, so calls are missing here/),
      await board.innerText(),
    );
    // pressing "All" draws the board again with nothing new: the button is still the one that a finger may be on
    const stays = await p.evaluate(() => {
      const pill = () => document.querySelector('.crimekinds button'),
        was = [document.querySelector('.crimeboard .err .btn'), pill()];
      pill().click();
      return [was[0].isConnected, was[1] !== pill()];
    });
    check('a button stays while nothing about it changes', stays[0] && stays[1], stays);
    half = 200;
    await board.getByRole('button', { name: /^Try again: .*torn office/ }).click();
    check(
      'and can be asked for again',
      (await t.until(() => !/did not arrive/.test(document.querySelector('.crimeboard').innerText))) &&
        (await t.says(/4 emergency calls in the last 24 hours from 2 services/)),
      await t.head(),
    );
    check(
      'a list that is renewed once a day is named, with the age of its newest call',
      /2 of them come from lists that are renewed only once a day/.test(await t.head()) &&
        /Renewed only once a day, so nothing newer is known there: nightly, police calls \(newest 12 h ago\)/.test(
          await board.innerText(),
        ),
      await board.innerText(),
    );
    check(
      'every service says how old its newest call is',
      /1 call, the newest|2 calls, the newest/.test(await board.innerText()) &&
        /No calls in the last 24 hours/.test(await board.innerText()),
      await board.innerText(),
    );
    await t.back('Last hour');
    check(
      'in the last hour only services with a call of that hour count',
      await t.says(/2 emergency calls in the last hour from 1 service\. 1 about/),
      await t.head(),
    );
    check(
      'who takes long is named after ten seconds',
      await t.says(/Complete except for calls, which has not answered yet/),
      await t.head(),
    );
    const patience = async () => {
        await t.later(25e3);
        free();
        return t.until(() => /3 emergency calls/.test(document.querySelector('.crimesum').innerText));
      },
      asks = () => t.asked.filter(u => u.includes('calls.test')).length,
      again = async () => {
        await t.later(6 * 6e4);
        await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      };
    check('its calls come in all the same', await patience(), await t.head());
    check('once slow is no reason to leave it out', !/slow twice/.test(await board.innerText()));
    await again();
    check('so it is asked again', await until(() => asks() === 2), t.asked);
    await t.later(25e3);
    free();
    check(
      'one that was slow twice is not asked again by itself, and says so',
      await t.says(/calls office was slow twice, so it is not asked again by itself/),
      await board.innerText(),
    );
    const others = t.asked.filter(u => u.includes('left.test')).length;
    await again();
    await until(() => t.asked.filter(u => u.includes('left.test')).length > others);
    check('the others still are', asks() === 2 && t.asked.filter(u => u.includes('left.test')).length > others, t.asked);
    await board.getByRole('button', { name: 'Try again: calls office' }).click();
    check('and it can be asked by hand', await until(() => asks() === 3), t.asked);
    free();
    check('no errors while waiting', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* several offences of one case */
  async () => {
    const of = (id, what, more) => crime(id, what, 6, { case: '26-7', ...more }),
      t = await start(HERE, {
        'town.test': [of(1, 'VANDALISM'), of(2, 'BATTERY'), of(3, 'THEFT'), crime(4, 'THEFT', 8), crime(5, 'TRAFFIC STOP', 8)],
        'county.test': [],
        'calls.test': [],
      }),
      { p, board } = t;
    check('one case with three offences is one incident', await t.says(/2 reported crimes within 1 km/), await t.head());
    const line = await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().innerText();
    check('it is named after the gravest and says how many there were', /^Battery\n.*, 3 offences$/.test(line), line);
    await board.getByRole('button', { name: /^Theft, burglary, fraud/ }).click();
    check(
      'and it is found under every kind that it holds',
      (await t.drawn('crime', 2)) && (await t.list()).map(x => x.split(' ')[0]).join() === 'Battery,Theft',
      await t.list(),
    );
    await board.getByRole('button', { name: /^All/ }).click();
    await p.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().click();
    check(
      'its details name the others',
      await t.until(() => {
        const x = document.querySelector('.side.r').innerText;
        return /3 in this one incident\. Also: /.test(x) && /Vandalism/.test(x) && /Theft/.test(x);
      }),
      await p.locator('.side.r').innerText(),
    );
    check('what was left out says why', /1 is left out here: daily work, such as traffic stops/.test(await board.innerText()));
    check(
      'counting the kinds on the map does not write a page about each of them',
      await p.evaluate(() => {
        const d = S.data.crime,
          b = d.brief(0);
        return b.kind && Object.keys(b).join() === 'kind';
      }),
    );
    check('no errors with one case', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* live calls are looked up again, politely */
  async () => {
    let l = CALLS,
      ok = true;
    const t = await start(HERE, {
        'town.test': TOWN,
        'county.test': [],
        'calls.test': u => (ok ? within(l, u) : { status: 500, body: '' }),
      }),
      { p } = t,
      asks = h => t.asked.filter(u => u.includes(h)).length,
      hide = on =>
        p.evaluate(on => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
          document.dispatchEvent(new Event('visibilitychange'));
        }, on);
    await t.says(/3 reported crimes[\s\S]*1 emergency call/);
    check(
      'the list says when it was looked up',
      /looked up at \d\d:\d\d:\d\d your time/.test(await p.innerText('.side.r')),
      await p.innerText('.side.r'),
    );
    await hide(true);
    await t.later(130e3);
    await hide(true); // the moment at which it would look again
    check('a hidden page asks nothing', asks('calls.test') === 1, t.asked);
    l = [crime('b', 'Rescue', 0.001), ...CALLS];
    await hide(false);
    check('back in front, new calls come in', await t.says(/2 emergency calls/), await t.head());
    check('they are on the map too', await t.drawn('crimelive', 2));
    check('only the live source was asked again', asks('calls.test') === 2 && asks('town.test') === 1, t.asked);
    ok = false;
    await t.later(130e3);
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    check(
      'when it fails, what was there stays and is called old',
      (await t.says(/calls office did not answer/)) &&
        /2 emergency calls/.test(await t.head()) &&
        /may be out of date/.test(await t.board.innerText()) &&
        (await t.dots('crimelive')) === 2,
      await t.board.innerText(),
    );
    await t.ctx.close();
  },

  /* near me, only when asked, and not to the metre */
  async () => {
    const t = await start(
        '#/map/crime',
        { 'town.test': TOWN, 'county.test': [], 'calls.test': [], 'monthly.test': [] },
        { permissions: ['geolocation'], geolocation: { latitude: 40.00123, longitude: -100.00456 } },
      ),
      { p, board } = t;
    await board.getByRole('button', { name: 'Near me' }).click();
    check(
      'Near me finds what is around',
      await t.says(/3 reported crimes within 1 km of your location/),
      await board.innerText(),
    );
    check(
      'a picture of the map can say who published them and from when they are',
      await t.until(() => {
        const [a, b] = ['crime', 'crimelive'].map(k => (S.viewData[k] || S.data[k])?.told());
        return /^town office, \d+ \w+ \d{4} to \d+ \w+ \d{4}$/.test(a) && b === 'none known here';
      }),
      await p.evaluate(() => ['crime', 'crimelive'].map(k => (S.viewData[k] || S.data[k])?.told())),
    );
    const q = new URL(t.asked[0]).searchParams;
    check('the publishers learn the position only roughly', q.get('lat') === '40.001' && q.get('lon') === '-100.005', String(q));
    check('and the address does not hold it', (await p.evaluate(() => location.hash)) === '#/map/crime');
    await p.evaluate(() => S.map.jumpTo({ center: [-100, 45], zoom: 12 }));
    await board.getByRole('button', { name: 'Use the middle of the map' }).click();
    check(
      'the middle of the map can be used',
      (await t.says(/within 1 km of the middle of the map/)) &&
        (await until(() => t.asked.some(u => u.includes('monthly') && u.includes('lat=45')))),
      t.asked,
    );
    const named = await p.evaluate(async () => (await import('./js/core/here.js')).here().name);
    check('and has a name that other parts and a case can use', named === '45.00000, -100.00000', named);
    const bar = await p.evaluate(() => location.hash);
    check('the address, which somebody else may open, names no middle of a map', bar === '#/map/crime/45.0000,-100.0000', bar);
    await p.evaluate(() => (location.hash = '#/map/crime/40.0000,-100.0000'));
    check('a place without a name in the address can be looked at', await t.says(/within 1 km of the place in the address/));
    const other = await p.evaluate(async () => (await import('./js/core/here.js')).here().name);
    check('and is called by its position elsewhere', other === '40.00000, -100.00000', other);
    await t.ctx.close();
    const no = await start('#/map/crime', {}, { permissions: [] });
    await no.board.getByRole('button', { name: 'Near me' }).click();
    check(
      'when the browser says no, that is explained, with what to press to allow it',
      await no.until(() => /type a place/i.test(document.querySelector('dialog[open] .inorder + .row')?.innerText)),
    );
    await no.ctx.close();
  },

  /* a phone whose browser paints the board only once it is complete, and so never says that it has grown */
  async () => {
    const early = () => {
        const R = window.ResizeObserver;
        window.ResizeObserver = class extends R {
          observe(el, o) {
            if (!el.classList.contains('board')) super.observe(el, o);
          }
        };
      },
      t = await start(HERE, { 'town.test': TOWN, 'county.test': [], 'calls.test': CALLS, ...QUIET }, { ...phone, early }),
      { p } = t,
      { fits, fitted } = circles(p);
    await t.says(/3 reported crimes/);
    for (const i of [1, 2, 3]) {
      // the last time on a phone so busy that the map has arrived before the app gets to measure the board
      if (i === 3)
        await p.evaluate(() => {
          const soon = window.setTimeout;
          window.setTimeout = (f, ms, ...a) => soon(f, ms || 2800, ...a);
        });
      await p.getByRole('tab', { name: 'Happening now' }).tap();
      await t.until(() => S.map.getZoom() < 3 && !S.map.isMoving());
      check(`what is happening now lies above the complete board, ${i}`, await allOfUS(p).inSight(), await allOfUS(p).at());
      // the buttons for what is on the map can come later than the map, and take some of its room
      const was = await p.evaluate(() => ((document.querySelector('.strip').hidden = true), S.map.getZoom()));
      await t.until(z => S.map.getZoom() > z + 0.05 && !S.map.isMoving(), was);
      await p.evaluate(() => (document.querySelector('.strip').hidden = false));
      check(`also when the buttons at the top come later, ${i}`, await allOfUS(p).inSight(), await allOfUS(p).at());
      await p.getByRole('tab', { name: 'Near a place' }).tap();
      await t.says(/3 reported crimes/);
      const seen = await fitted();
      check(`the circle fits the complete board all the same, ${i}`, fits(seen), seen);
    }
    check('no errors on that phone', !t.errs.length, t.errs);
    await t.ctx.close();
  },

  /* a phone: from a report that was opened in the list back to the list, which shows its circle again and the report in it. In two
     halves, since a slow machine takes minutes for it. */
  ...[1, 2].map(half => async () => {
    const t = await start(HERE, { 'town.test': TOWN, 'county.test': [], 'calls.test': CALLS, ...QUIET }, phone),
      { p } = t,
      { fits, fitted } = circles(p),
      tab = name => p.locator('.mobtabs').getByRole('button', { name, exact: true }).tap(),
      card = p.locator('.side.r'),
      /* Opens a line of a list, and waits until the map has gone there and is at rest. Gives the place. */
      opened = async list => {
        await p.getByRole('region', { name: list, exact: true }).locator('.item').first().tap();
        await t.until(() => S.el.dataset.sheet === 'item' && S.sel && S.map.getZoom() > 13.5 && !S.map.isMoving());
        return p.evaluate(() => S.sel?.pos);
      },
      /* Whether that place lies between the buttons at the top of the map and the board. */
      inSight = at =>
        t.until(at => {
          const { y } = S.map.project(at),
            box = S.map.getContainer().getBoundingClientRect(),
            board = document.querySelector('.board').getBoundingClientRect();
          return S.el.dataset.sheet === 'board' && !S.map.isMoving() && y > S.covered().top && box.top + y < board.top;
        }, at);
    await t.says(/3 reported crimes/);
    await fitted();
    const ways = [
      ['straight back'],
      ['after Close', () => card.getByRole('button', { name: 'Close', exact: true }).first().tap()],
      ['after a look at the map alone', () => tab('Map')],
      [
        'after going closer',
        async () => {
          await card.getByRole('button', { name: 'Go closer' }).tap();
          await t.until(() => S.map.getZoom() > 17 && !S.map.isMoving());
        },
      ],
    ];
    for (const [way, go] of half === 1 ? ways.slice(0, 2) : ways.slice(2)) {
      const at = await opened('Reported crimes');
      await go?.();
      await tab('Board');
      const seen = await fitted();
      check(`a report was opened, and the list shows its circle again: ${way}`, fits(seen), seen);
      check(`and the report lies in the part that is free: ${way}`, !!at && (await inSight(at)), at);
    }
    if (half === 2) {
      await p.getByRole('tab', { name: 'Happening now' }).tap();
      await t.until(() => S.map.getZoom() < 3 && !S.map.isMoving());
      const at = await opened('Happening now');
      await tab('Board');
      check(
        'so does the list of what is happening now: it is seen from afar again, and the call too',
        (await t.until(() => S.map.getZoom() < 3)) && (await inSight(at)),
        at,
      );
      // who moves the map himself has chosen what he looks at
      await opened('Happening now');
      await p.evaluate(() => S.map.zoomTo(12, { duration: 0 }, { originalEvent: new Event('touchmove') }));
      await tab('Board');
      check('a map that was moved by hand stays', (await inSight(at)) && (await p.evaluate(() => S.map.getZoom())) > 11);
    }
    check('no errors on the way back to the list', !t.errs.length, t.errs);
    await t.ctx.close();
  }),

  /* a phone, and the keyboard alone */
  async () => {
    const t = await start(
        '#/map/crime',
        { 'town.test': TOWN, 'county.test': [], 'calls.test': CALLS, ...QUIET },
        { ...phone, viewport: { width: 360, height: 740 } },
      ),
      { p, board } = t;
    check('a phone opens with the board', await t.until(() => document.querySelector('.crimeboard input')?.checkVisibility()));
    await board.getByLabel('City, address or area').fill('40.0, -100.0');
    await p.keyboard.press('Enter');
    check('Enter searches', await t.says(/3 reported crimes/), await board.innerText());
    check(
      'the result is brought into view',
      await t.until(() => {
        const a = document.querySelector('.crimesum').getBoundingClientRect(),
          b = document.querySelector('.board .body').getBoundingClientRect();
        return a.top >= b.top - 1 && a.top < b.top + 40;
      }),
    );
    const { free, fits, fitted } = circles(p);
    let seen = await fitted();
    check('the circle lies in the part of the map that the board leaves free, and fills it', fits(seen), seen);
    const then = seen;
    await p.locator('.mobtabs').getByRole('button', { name: 'Map' }).tap();
    for (let i = 0; i < 200 && !(seen && seen.free > then.free * 1.5 && seen.s - seen.n > (then.s - then.n) * 1.5); i++) {
      await p.waitForTimeout(100);
      seen = await free();
    }
    check('with the board away it is as large as the map allows', seen && seen.s - seen.n > (then.s - then.n) * 1.5, [
      then,
      seen,
    ]);
    const bar = p.locator('.mobtabs').getByRole('button', { name: 'Board' });
    await bar.tap();
    /* every way back to the list shows the circle that it is about */
    await p.getByRole('button', { name: 'Hide board' }).tap();
    await t.until(() => document.querySelector('.board').hidden);
    await bar.tap();
    seen = await fitted();
    check('so it does after the board was hidden and called back', fits(seen) && (await t.says(/3 reported crimes/)), seen);
    await p.evaluate(() => (location.hash = '#/map/world'));
    await t.until(() => S.module === 'world');
    await p.evaluate(() => {
      S.map.jumpTo({ center: [10, 50], zoom: 4 });
      location.hash = '#/map/crime';
    });
    await t.says(/3 reported crimes/);
    seen = await fitted();
    check('and after a look at another section', fits(seen), seen);
    await p.getByRole('tab', { name: 'Happening now' }).tap();
    await t.until(() => S.map.getZoom() < 3 && !S.map.isMoving());
    const usa = allOfUS(p);
    check(
      'what is happening now is looked at from afar, and the United States lie in the part that is free',
      await usa.inSight(),
      await usa.at(),
    );
    await p.getByRole('tab', { name: 'Near a place' }).tap();
    await t.says(/3 reported crimes/);
    await fitted();
    // the board gets a line more while the map is on its way
    await p.evaluate(() =>
      S.map.once('movestart', () =>
        setTimeout(() => {
          const b = document.querySelector('.board');
          b.style.minHeight = b.offsetHeight + 16 + 'px';
        }, 50),
      ),
    );
    await p.getByRole('tab', { name: 'Happening now' }).tap();
    await t.until(() => document.querySelector('.board').style.minHeight && S.map.getZoom() < 3 && !S.map.isMoving());
    check('also when the board grows a little meanwhile', await usa.inSight(), await usa.at());
    await p.evaluate(() => (document.querySelector('.board').style.minHeight = ''));
    await p.getByRole('tab', { name: 'Near a place' }).tap();
    await t.says(/3 reported crimes/);
    seen = await fitted();
    check('and after a look at what is happening everywhere', fits(seen), seen);
    const rows = await board
      .locator('.crimekinds .pill')
      .evaluateAll(l => new Set(l.map(x => x.getBoundingClientRect().top)).size);
    check(
      'the kinds stand in two rows, with short names',
      rows === 2 &&
        /Theft/.test(await board.locator('.crimekinds').innerText()) &&
        !/burglary/.test(await board.locator('.crimekinds').innerText()),
      rows,
    );
    check('the list stands on the board', (await board.locator('.item').count()) === 4);
    const wide = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
      document.querySelector('.crimeboard').scrollWidth - document.querySelector('.board .body').clientWidth,
    ]);
    check('it fits a narrow phone', wide[0] <= wide[1] && wide[2] <= 1, wide);
    const small = await p.evaluate(() =>
      [...document.querySelectorAll('.crimeboard button, .crimeboard select, .crimeboard input, .board [role=tab]')]
        .map(b => [b.innerText || b.ariaLabel, b.getBoundingClientRect()])
        .filter(([, r]) => r.width && (r.width < 32 || r.height < 39.5))
        .map(([n]) => n),
    );
    check('nothing to tap is too small', !small.length, small);
    const low = () => {
      const b = document.querySelector('.board .panel').getBoundingClientRect(),
        m = document.querySelector('.mobtabs').getBoundingClientRect();
      return b.bottom - m.top;
    };
    check(
      'the board ends above the tabs and scrolls inside',
      await until(async () => (await p.evaluate(low)) <= 1),
      await p.evaluate(low),
    );
    await board.getByRole('region', { name: 'Reported crimes', exact: true }).locator('.item').first().tap();
    check(
      'a report opens as a small card over the map',
      await t.until(
        () =>
          document.querySelector('.mapview').dataset.sheet === 'item' &&
          /Theft/.test(document.querySelector('.seltitle')?.innerText),
      ),
    );
    check('no errors on a phone', !t.errs.length, t.errs);
    await t.ctx.close();
  },
];
/* Waits for something in this test, not on the page. */
async function until(f, ms = 40000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 50))) if (await f()) return true;
  return false;
}
await together(jobs, e => check('a test ran to its end', false, e.message.slice(0, 400)), 4);
await Promise.all(brs.map(b => b.close()));
close();
done();
