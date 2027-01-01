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
  G103 G109 = Grob glider`,
);
add(
  'small plane',
  `C150 C152 = Cessna 150
  C162 = Cessna Skycatcher
  C170 C172 C72R = Cessna 172
  C175 C177 C77R C180 C182 C82R C82S C82T C185 = Cessna 180 family
  C205 C206 C06T C207 C210 P210 T210 = Cessna 210 family
  C310 C320 C335 C336 C337 C340 C402 C404 C411 C414 C421 = Cessna with two engines
  P28A P28B P28R P28T P28S P28U = Piper Cherokee
  P32R P32T PA32 = Piper Cherokee Six
  J3 PA11 PA12 PA14 PA16 PA18 PA20 PA22 = Piper Cub family
  PA23 PA24 PA27 PA30 PA31 PA34 PA38 PA44 PAY1 PAY2 PAY3 PAY4 = Piper
  PA46 P46T M600 = Piper Malibu
  BE17 BE18 BE19 BE23 BE24 BE33 BE35 BE36 B36T BE50 BE55 BE56 BE58 BE60 BE76 BE77 BE95 = Beechcraft
  SR20 SR22 S22T = Cirrus
  DA20 DV20 DA40 DA42 DA50 DA62 = Diamond
  M20P M20T = Mooney
  AA1 AA5 AG5B = Grumman
  AC11 AC50 AC68 AC90 AC95 = Commander
  BL8 BL17 CH7A CH7B = Bellanca
  LNC2 LNC4 LEG2 COL3 COL4 = Lancair or Columbia
  RV3 RV4 RV6 RV7 RV8 RV9 RV10 RV12 RV14 = Van’s RV, built at home
  LGEZ VEZE = Rutan Long-EZ, built at home
  DR40 R300 = Robin
  TAMP TOBA TRIN TB20 TB21 RALL = Socata
  TBM7 TBM8 TBM9 TBM = TBM
  P06T P208 P92 = Tecnam
  CTLS CTSW EV97 WT9 TL20 TL30 SVNH PIVI VL3 PNR2 PNR3 = light sports plane
  PC6P PC6T = Pilatus Porter
  BN2P BN2T = Islander
  GA8 = Airvan
  KODI = Kodiak
  AN2 = Antonov An-2`,
);
add('for spraying fields or fighting fires', 'AT3P AT3T AT5T AT6T AT8T PA25 PA36 = Crop duster');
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
  A149 A189 = Leonardo AW family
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
  R22 R44 R66 = Robinson
  H500 EXPL = Hughes or MD 500
  H269 = Schweizer 300
  B47G B47J = Bell 47
  B505 B427 B430 B222 B230 = Bell
  A169 = Leonardo AW169
  EN28 EN48 = Enstrom
  G2CA = Guimbal Cabri
  KA32 = Kamov Ka-32
  B105 = Bo 105`,
);
add('tilting rotors', 'V22 = Osprey');
add(
  'business jet',
  `C500 C501 C510 C551 C55B C25M C650 C560 C56X C550 C525 C25A C25B C25C C680 C68A C700 C750 = Cessna Citation
  GLF3 GLF4 GLF5 GLF6 GA5C GA6C GA7C GALX = Gulfstream
  GLEX GL5T GL6T GL7T = Bombardier Global
  CL30 CL35 CL60 = Challenger
  LJ35 LJ45 LJ60 LJ31 LJ75 = Learjet
  FA10 FA20 FA50 FA7X FA8X F900 F2TH FA6X = Falcon
  E35L E135 E145 E545 E550 = Embraer jet
  HDJT = HondaJet
  H25A H25B H25C HA4T BE40 PRM1 = Hawker or Beechjet
  E50P E55P = Embraer Phenom
  GA8C GLF2 ASTR G150 G280 = Gulfstream
  LJ23 LJ24 LJ25 LJ40 LJ55 LJ70 = Learjet
  SF50 = Cirrus Vision Jet
  EA50 = Eclipse
  PC24 = Pilatus PC-24
  P180 = Piaggio Avanti
  SBR1 = Sabreliner`,
);
add(
  'airliner',
  `B736 B737 B738 B739 B732 B733 B734 B735 B37M B38M B39M B3XM = Boeing 737
  B712 = Boeing 717
  B752 B753 = Boeing 757
  B741 B742 B743 B744 B748 = Boeing 747
  B763 B764 = Boeing 767
  B772 B773 B77W B77L B778 B779 = Boeing 777
  B788 B789 B78X = Boeing 787
  B722 B721 = Boeing 727
  A318 A319 A320 A321 A19N A20N A21N = Airbus A320 family
  BCS1 BCS3 = Airbus A220
  A30B A306 = Airbus A300
  A333 A338 = Airbus A330
  A388 = Airbus A380
  A342 A343 A345 A346 = Airbus A340
  A359 A35K = Airbus A350
  T134 T154 T204 = Tupolev
  IL62 IL96 = Ilyushin
  D328 J328 = Dornier 328
  E170 E75L E75S E190 E195 = Embraer E-Jet
  E275 E290 E295 = Embraer E-Jet E2
  E120 = Embraer Brasilia
  CRJ1 CRJ2 CRJ7 CRJ9 CRJX = CRJ
  MD81 MD82 MD83 MD87 MD88 MD90 DC91 DC93 DC94 DC95 = DC-9 or MD-80 family
  MD11 DC10 = MD-11 or DC-10
  DC3 DC3T = DC-3
  F50 F70 F100 = Fokker
  RJ1H RJ70 RJ85 = Avro RJ
  SB20 SF34 = Saab
  JS31 JS32 JS41 = Jetstream
  B190 = Beechcraft 1900
  SU95 = Sukhoi Superjet
  AJ27 C909 = Comac C909
  C919 = Comac C919`,
);
add(
  '',
  `GLID AS20 AS21 AS22 AS24 AS25 AS26 AS28 AS29 AS30 AS31 AS33 DISC DUOD LS1 LS3 LS4 LS6 LS7 LS8 LS10 VENT VENU DG10 DG1T DG20 DG30 DG40 DG50 DG80 JANU NIMB NIM4 ARCU ARCP PISZ SZ50 K8B ASTI CIRR LK17 JS1 JS3 = Glider`,
);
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

/** Masts and vehicles on airfields broadcast where they are as well, in the same list. */
export const flies = a => !/^(GND|SERV|EMER|TWR)$/.test(a.t || '');
/** What the feed calls military, without the masts on the ground and without private planes: small ones that call themselves by
 *  their number plate are listed by mistake. */
export const isMilitary = a => {
  const name = (a.flight || '').replace(/@/g, '').trim();
  return flies(a) && !(name && name === (a.r || '') && /^N\d/.test(name));
};
