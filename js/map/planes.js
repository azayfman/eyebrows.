// Military aircraft: which of those in the feed are meant, and what their short type codes stand for. The page and the data
// builder both use it.

/* The codes of the International Civil Aviation Organization: [name, what it is for]. */
const TYPES = {};
const add = (what, list) => {
  for (const l of list.trim().split('\n')) {
    const [codes, name] = l.trim().split(' = ');
    for (const c of codes.split(' ')) TYPES[c] = [name, what];
  }
};
add(
  'transport',
  `C130 C30J L100 = Hercules
  C17 = Globemaster III
  C5 C5M = Galaxy
  C160 = Transall
  C295 = Airbus C295
  CN35 = CN-235
  C27J G222 = Spartan
  C212 = Aviocar
  A400 = Airbus Atlas
  A124 = Antonov An-124
  A140 = Antonov An-140
  AN12 = Antonov An-12
  AN24 AN26 = Antonov An-26
  AN30 AN32 = Antonov An-32
  AN72 = Antonov An-72
  IL76 = Ilyushin Il-76
  Y20 = Xian Y-20
  Y8 Y9 = Shaanxi Y-8 or Y-9
  C2 = Kawasaki C-2 or Greyhound
  C1 = Kawasaki C-1
  E390 = Embraer Millennium
  M28 AN28 = Skytruck
  DHC6 = Twin Otter
  DHC5 = Buffalo
  AT43 AT45 AT46 = ATR 42
  AT72 AT75 AT76 = ATR 72
  SH36 SH33 = Sherpa
  B461 B462 B463 = BAe 146`,
);
add(
  'tanker',
  `K35R K35E K35A KC35 = Stratotanker
  KC10 = Extender
  KC46 = Pegasus
  B762 = Boeing 767 (Pegasus)
  A332 A330 A339 = Airbus A330 or MRTT
  A310 = Airbus A310 or MRTT`,
);
add(
  'sea patrol',
  `P8 = Poseidon
  P3 = Orion
  P1 = Kawasaki P-1
  ATLA = Atlantique`,
);
add(
  'watching and command',
  `E3TF E3CF E3 = AWACS Sentry
  E2 E2C E2D = Hawkeye
  E7WT E737 = Wedgetail
  E6 = Mercury
  R135 = RC-135
  WC13 = Hercules for weather
  Q4 = Global Hawk
  Q9 = Reaper drone
  Q1 = Predator drone
  HRON = Heron drone
  BTB2 = Bayraktar TB2 drone
  U2 = Dragon Lady`,
);
add(
  'light transport or patrol',
  `BE20 B350 B300 BE30 = King Air
  BE9L BE9T = King Air 90
  SW4 = Metroliner
  DH8A DH8B DH8C DH8D = Dash 8
  PC12 = Pilatus PC-12
  C208 = Caravan`,
);
add(
  'fighter',
  `F16 = Fighting Falcon
  F15 = Eagle
  F18 F18H F18S FA18 = Hornet
  F22 = Raptor
  F35 F35A F35B F35C VF35 = Lightning II
  EUFI = Eurofighter Typhoon
  RFAL = Rafale
  MIR2 = Mirage 2000
  TOR = Tornado
  SB39 = Gripen
  A10 = Thunderbolt II
  AV8B HAR = Harrier
  F4 = Phantom
  F5 = Tiger II
  AMX = AMX
  MG29 = MiG-29
  SU25 = Sukhoi Su-25
  SU27 SU30 = Sukhoi Su-27 family`,
);
add(
  'bomber',
  `B52 = Stratofortress
  B1 B1B = Lancer
  B2 = Spirit`,
);
add(
  'trainer',
  `TEX2 = Texan II
  T38 = Talon
  T45 = Goshawk
  T34T T34P = Mentor
  HAWK = Hawk
  PC7 PC7T = Pilatus PC-7
  PC9 = Pilatus PC-9
  PC21 = Pilatus PC-21
  M346 = Master
  M339 = Aermacchi MB-339
  L39 = Albatros
  L159 = Alca
  AJET = Alpha Jet
  TUCA E314 = Tucano
  K8 = Karakorum
  SF25 SF26 SF260 = SF-260
  G115 G120 G12T = Grob
  G103 G109 = Grob glider
  DA40 DA42 = Diamond
  C172 = Cessna 172
  SR20 SR22 = Cirrus
  P28A = Piper Cherokee`,
);
add(
  'helicopter',
  `H60 S70 UH60 = Black Hawk or Seahawk
  H47 CH47 = Chinook
  H64 = Apache
  H53 H53S H53K = Stallion
  H46 = Sea Knight
  H1 UH1 B212 B412 UH1Y = Huey family
  AH1 = Cobra
  B06 B407 B429 = Bell
  EC45 BK17 = Airbus H145
  EC35 = Airbus H135
  EC20 = Airbus H120
  GAZL = Gazelle
  EC25 AS32 AS3B = Super Puma
  EC75 = Airbus H175
  EC55 AS65 = Dauphin family
  EC30 AS50 AS55 = Ecureuil
  NH90 = NH90
  EH10 = Merlin
  A109 A119 = Leonardo A109
  A139 = Leonardo AW139
  A149 A169 A189 = Leonardo AW family
  A129 = Mangusta
  LYNX = Lynx or Wildcat
  S61 = Sea King
  S92 = Sikorsky S-92
  S76 = Sikorsky S-76
  TIGR = Tiger
  PUMA SA33 = Puma
  MI8 MI17 = Mil Mi-8
  MI24 = Mil Mi-24
  MI26 = Mil Mi-26
  R44 R66 = Robinson
  B105 = Bo 105`,
);
add('tilting rotors', 'V22 = Osprey');
add(
  'business jet',
  `C560 C56X C550 C525 C25A C25B C25C C680 C68A C700 C750 = Cessna Citation
  GLF3 GLF4 GLF5 GLF6 GA5C GA6C GA7C GALX = Gulfstream
  GLEX GL5T GL6T GL7T = Bombardier Global
  CL30 CL35 CL60 = Challenger
  LJ35 LJ45 LJ60 LJ31 LJ75 = Learjet
  FA10 FA20 FA50 FA7X FA8X F900 F2TH FA6X = Falcon
  E35L E135 E145 E545 E550 = Embraer jet
  HDJT = HondaJet
  H25B H25C BE40 = Hawker`,
);
add(
  'airliner',
  `B736 B737 B738 B739 B732 B733 B734 B735 B37M B38M = Boeing 737
  B752 B753 = Boeing 757
  B741 B742 B743 B744 B748 = Boeing 747
  B763 B764 = Boeing 767
  B772 B77W B77L = Boeing 777
  B788 B789 = Boeing 787
  B722 B721 = Boeing 727
  A318 A319 A320 A321 A20N A21N = Airbus A320 family
  A342 A343 A345 A346 = Airbus A340
  A359 A35K = Airbus A350
  T134 T154 T204 = Tupolev
  IL62 IL96 = Ilyushin
  D328 J328 = Dornier 328
  E170 E190 E195 = Embraer E-Jet
  CRJ2 CRJ7 CRJ9 = CRJ`,
);
TYPES.GLID = ['Glider', ''];
TYPES.BALL = ['Balloon', ''];
TYPES.SHIP = ['Airship', ''];
TYPES.GYRO = ['Gyrocopter', ''];
TYPES.ULAC = ['Ultralight', ''];

/** "Hercules, transport (C30J)". A code that is not known stays as it is; no code gives nothing. */
export function planeType(code) {
  const [name, what] = TYPES[code] || [];
  if (code === 'ZZZZ') return 'Type without a code';
  return name ? `${name}${what ? ', ' + what : ''} (${code})` : code || '';
}

/** What the feed calls military, without the masts on the ground and without private planes: small ones that call themselves by
 *  their number plate are listed by mistake. */
export const isMilitary = a => {
  const name = (a.flight || '').replace(/@/g, '').trim();
  return a.t !== 'TWR' && !(name && name === (a.r || '') && /^N\d/.test(name));
};
