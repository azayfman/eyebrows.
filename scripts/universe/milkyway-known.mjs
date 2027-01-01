// What people have worked out about single nebulae and the catalogues do not say: distances, names, and which entries are one and the same.
// Used by milkyway.mjs.

/**
 * Regions of the sky where what one sees belongs to one group of clouds: [name, right ascension, declination, radius in degrees, parsecs].
 * A nebula in one of them whose own distance nobody has measured stands as far away as the group.
 * From Zucker and others 2019 and 2020 (doi 10.1051/0004-6361/201936145) unless something else is named.
 */
export const GROUPS = [
  ['Orion A', 84.4, -6, 3.4, 400],
  ['Orion B', 85.6, -0.4, 3.4, 400],
  ['Orion, western edge', 78, -4.5, 2.6, 400],
  ['Rings of Lambda Orionis', 83.8, 9.9, 5.2, 400],
  ['Perseus Cloud', 52.8, 31, 2.6, 294],
  ['Perseus Cloud, IC 348', 56.4, 32.1, 1.5, 320], // Ortiz-Leon and others 2018
  ['California Cloud', 67.5, 35.4, 1.2, 530], // Dzib and others 2018
  ['Pleiades', 56.8, 24.2, 3, 136],
  ['Taurus Cloud', 67.5, 24, 7, 140],
  ['Scorpius and Ophiuchus', 244.5, -23, 7, 140],
  ['Around Zeta Ophiuchi', 249.3, -10.6, 3, 135],
  ['Pipe Nebula', 260.5, -26, 4.2, 150], // Alves and Franco 2007
  ['Lupus Clouds', 239, -37, 6, 160],
  ['Corona Australis', 285.6, -37, 2, 150],
  ['Chamaeleon I', 166.8, -77, 2.5, 190],
  ['Cepheus Flare', 318, 68, 3, 345],
  ['Cepheus Flare, east', 333, 71.5, 2.5, 345],
  ['Around IC 1396', 324.5, 57.5, 1.4, 900],
  ['Cocoon Nebula', 328.3, 47.3, 0.4, 770], // its star BD+46 3474 in Gaia
  ['Cepheus OB4', 1.2, 67.2, 1.2, 850],
  ['Around NGC 7129', 325.7, 66.2, 0.5, 910],
  ['Monoceros OB1', 98.8, 9.6, 2, 720],
  ['Monoceros OB2', 98.6, 3.2, 2.2, 1550], // the Rosette Nebula
  ['Monoceros R2', 92.3, -6.4, 1.6, 780],
  ['Canis Major OB1', 106.2, -11.4, 1.8, 1180],
  ['Heart and Soul', 39.5, 61.4, 4, 1954], // the cluster IC 1805 in Gaia
  ['North America and Pelican', 313.5, 43.5, 2.6, 795],
  ['Cygnus X, NGC 6914', 306.2, 42.4, 0.6, 950],
  ['Between the Lagoon and the Trifid', 271.6, -24, 1.4, 1300],
  ['Beside the Omega Nebula', 275.1, -16.1, 0.5, 1550],
  ['Around IC 1284', 274.3, -19.8, 0.5, 1800], // Brand and Blitz 1993
  ['Gemini OB1', 92.5, 20.5, 0.8, 2100],
  ['Carina Arm, NGC 3576', 168, -61.3, 0.4, 2770], // de Pree and others 1999
  ['Vela Remnant', 129.5, -45.6, 4, 287], // Dodson and others 2003
];

/**
 * Where the speed of the gas does not tell its distance: [name, galactic longitude from, to, latitude from, to, parsecs]. In the Perseus
 * Arm it moves so oddly that it seems to be twice as far away as it is (Xu and others 2006, Hachisuka and others 2006).
 */
export const SPEED = [['W3, W4 and W5', 133, 138.7, 0, 1.75, 1954]];

/**
 * Distances in parsecs of single nebulae, or the star (number of Henry Draper, Hipparcos or Gaia) or the cluster that lights it. They win over what
 * the catalogues say. A nebula goes to its star where the star is measured better: by Gaia's third catalogue or, when it is near, by Hipparcos.
 * Most numbers in the catalogues of nebulae come from the light of the same star or from the speed of the gas and are good to a fifth at best.
 * Which star it is: Sharpless 1959, van den Bergh 1966, Avedisova and Kondratenko 1984, Magakian 2003, and the paper that is named.
 */
export const FAR = {
  'Sh2-1': 'HD 143018', // Pi Scorpii
  'Sh2-2': 'HD 153919',
  'Sh2-7': 'HD 143275', // Delta Scorpii
  'Sh2-9': 'HD 147165', // Sigma Scorpii
  'Sh2-10': 'HD 155806',
  'Sh2-13': 'HD 158186',
  'Sh2-22': 'HD 162978', // 63 Ophiuchi
  'Sh2-27': 'HD 149757', // Zeta Ophiuchi
  'Sh2-29': 'HD 165921',
  'Sh2-41': 'HD 167771',
  'Sh2-42': 'HD 166287',
  'Sh2-44': 'HD 167633',
  'Sh2-46': 'HD 165319',
  'Sh2-68': 403, // the white star in its middle in Gaia: 4276328581046447104
  'Sh2-80': 'HIP 94289', // WR 124, whose own gas it is
  'Sh2-85': 'HD 177347',
  'Sh2-92': 'HD 186943', // WR 127
  'Sh2-126': 'HD 214680', // 10 Lacertae
  'Sh2-130': 'HD 197911',
  'Sh2-132': 'HD 211853', // GP Cephei
  'Sh2-134': 'HD 210839', // Lambda Cephei
  'Sh2-145': 'HD 213023',
  'Sh2-150': 'HD 213405',
  'Sh2-160': 'HD 218323',
  'Sh2-171': 1050, // three hot stars of Berkeley 59 in Gaia: HIP 139, 172 and 118113
  'Sh2-202': 1100, // five stars of Camelopardalis OB1 in Gaia: HIP 15063, 15139, 15150, 15584 and 15600
  'Sh2-205': 'HD 24431',
  'Sh2-230': 1970, // HD 35633 and HD 35653 in Gaia
  'Sh2-261': 'HD 41997',
  'Sh2-263': 'HD 34989',
  'Sh2-280': 'HD 46573',
  'Sh2-282': 'HD 47432',
  IC1274: 'HD 314031',
  NGC3199: 'HD 89358', // WR 18
  NGC6726: 'HD 176386',
  'HII293.613-01.291': 'HD 99897',
  NGC1333: 294, // Ortiz-Leon and others 2018
  IC348: 320,
  IC446: 720, // Monoceros R1, as IC 447
  NGC1977: 400,
  NGC1980: 400,
  NGC2023: 'HD 37903',
  NGC2071: 400,
  NGC2261: 720, // Hubble's Variable Nebula, with NGC 2264
  NGC1555: 'HIP 20390', // T Tauri
  NGC1788: 'Gaia 3213015148094107392', // HD 293815
  NGC2149: 'Gaia 3005338837787932544', // BD-09 1310
  NGC2163: 'Gaia 3373609228036492032', // LkHa 208
  NGC2736: 287, // the Pencil is part of the Vela remnant
  NGC2282: 'Gaia 3125738079748441344', // HD 289120
  NGC2316: 1100, // Teixeira and others 2004
  NGC2626: 1000, // Vela Molecular Ridge: Liseau and others 1992
  NGC3247: 4160, // Westerlund 2: Vargas Alvarez and others 2013
  IC2599: 2350, // NGC 3324, the Cosmic Cliffs, part of the Carina clouds
  NGC5367: 'Gaia 6114205804964036096', // the brighter one of a pair, CD-39 8581
  NGC6164: 'HD 148937',
  NGC6188: 1144, // as far as NGC 6193, whose brightest star HD 150136 makes it glow
  NGC7027: 890, // Masson 1989
  NGC3503: 2900, // Pinheiro and others 2010
  IC4954: 2000, // Racine 1969
  IC4955: 2000,
  'Sh2-101': 2200, // the Tulip, beside Cygnus X-1: Miller-Jones and others 2021
  'Sh2-308': 1510, // EZ Canis Majoris in Gaia
  'Sh2-136': 'Gaia 2222370083595582592', // BD+67 1300
  'Sh2-185': 'HD 5394', // Gamma Cassiopeiae
  IC59: 'HD 5394',
  IC63: 'HD 5394',
  IC2220: 'HD 65750',
  IC1287: 'HD 170740',
  IC1271: 1330, // HD 165052 in the Lagoon Nebula
  IC444: 1654, // 12 Geminorum, in Sharpless 249
  IC1995: 'HD 23985', // Barnard saw a glow around this star
  IC2631: 'HD 97300',
  IC4591: 'HD 145482', // 13 Scorpii
  IC4592: 137, // the third star of Nu Scorpii in Gaia, which is measured far better than the bright ones
  IC4601: 'HD 147010',
  IC4678: 'HD 165345',
  IC4685: 'HD 165921', // 11 Sagittarii
  IC4812: 'HD 176269',
  NGC6589: 'Gaia 4094466956957963904', // HD 167638
  NGC6590: 'Gaia 4094447921663096704', // HD 313095
  'HII078.869+02.768': 'HIP 100289', // V1685 Cygni: Hillenbrand and others 1995
  'Sh2-12': 1110, // NGC 6383: Cantat-Gaudin and others 2020
  'Sh2-64': 436, // W40: Ortiz-Leon and others 2017
  // HD 42088 in its middle and a dozen stars around it that move with it have a parallax of 0.53 to 0.58 in Gaia. (The radio source of Reid and
  // others 2009, 2100 parsecs away, shines in another cloud, a degree north of it.)
  'Sh2-252': 1800,
  // one group of clouds with a radio source in its middle: Burns and others 2016
  ...Object.fromEntries([254, 255, 256, 257, 258].map(n => ['Sh2-' + n, 1780])),
  'Sh2-296': 1180,
  'Sh2-310': 1330, // the cluster NGC 2362 in its middle, Tau Canis Majoris
  'Sh2-313': 'HIP 62905', // LW Hydrae, the star of Abell 35
  'Sh2-142': 2600, // NGC 7380: Chen and others 2011
  'Sh2-237': 2300, // NGC 1931: Lim and others 2015
  'Sh2-3': 'Gaia 5973104687505369088', // RCW 120: CD-38 11636, a close pair
  'Sh2-100': 8000, // Brand and Blitz 1993
  'Sh2-109': 1400, // Cygnus X: Rygl and others 2012
  'Sh2-115': 3000, // the cluster Berkeley 90: Maiz Apellaniz and others 2020
  'Sh2-158': 2650, // NGC 7538: Moscadelli and others 2009
  'Sh2-201': 1954, // in the east of W5
  'Sh2-236': 3300, // the cluster NGC 1893; Brand and Blitz 1993 have 3200
  'Sh2-284': 4500, // the cluster Dolidze 25: Negueruela and others 2015
  IC1310: 'Berkeley 50',
  vdB130: 'vdBergh 130',
  NGC2183: 780, // Monoceros R2
  'HII133.712+01.221': 1954, // W3: Xu and others 2006
  'HII336.515-01.479': 1144, // RCW 108, beside NGC 6188
  'SNRG343.1-02.3': 2600, // as the pulsar B1706-44 beside it: Dodson and Golap 2002
  'SNRG284.3-01.8': 3200, // as its pulsar: Klingler and others 2022; Ruiz and May 1986 have 2900
  'SNRG039.7-02.0': 5500, // W50, blown up by SS 433: Blundell and Bowler 2004
  'PNG054.2-03.4': 4600, // the Necklace: Corradi and others 2011
};

/**
 * Stars (numbers of Hipparcos) that light a nebula, have thrown it off or were born in it, or that belong to a cluster, and that stand where it
 * stands: nebula or cluster -> stars. Its distance comes from many stars or from a radio source and is better than theirs. Gaia measures very
 * bright stars and close pairs badly: Iota Orionis would be twice as far away as the nebula around it, and HD 17520 seven times nearer.
 */
export const MOVED = {
  M8: [88469, 88581], // 9 Sagittarii, HD 165052
  M16: [89753],
  M17: [89963, 89956], // HD 168625 and HD 168607, two of the brightest stars of the Milky Way side by side
  M20: [88333], // HD 164492
  NGC281: [4121],
  NGC1333: [16243],
  NGC1980: [26241], // Iota Orionis
  NGC2071: [27309],
  NGC2237: [31149], // HD 46223
  NGC2264: [31955], // HD 47777, which moves with the cluster
  NGC2359: [35378], // WR 7
  NGC3372: [52308, 52405, 52444, 52488, 52526, 52628], // WR 22, HD 92964, HD 93028, WR 24, QZ Carinae, HD 93403
  M42: [26345, 26314], // HD 37209, HD 37150
  NGC1981: [26234], // HD 37016
  NGC6188: [81651], // HD 150041
  NGC6250: [83008, 83039],
  NGC6726: [93449], // R Coronae Australis
  NGC7023: [103763], // HD 200775
  IC348: [17465, 17468], // the second is BD+31 643
  IC1396: [106886, 106774, 106937, 107250, 107272], // HD 206267 and four others of Cepheus OB2
  IC1805: [12495],
  IC1848: [13296, 13308, 13468], // HD 17505, HD 17520, HD 237019
  IC2944: [56726, 56757, 56890, 56897], // HD 101131, HD 101190, HD 101413, HD 101436
  IC2599: [52004], // V370 Carinae: this glowing edge has its first name from the cluster NGC 3324 around it
  IC4601: [80019, 80062, 80063], // HD 147009, 147103 and 147104
  IC4628: [82936, 82876], // HD 152723, HD 152623
  IC4706: [89804],
  IC4812: [93371], // HD 176270, a bright pair with HD 176269
  vdB80: [31045], // BD-09 1497
  'Sh2-12': [86011, 85985], // HD 159176 and V701 Scorpii in NGC 6383
  'Sh2-37': [89647],
  'Sh2-50': [90299], // WR 115
  'Sh2-54': [89681, 89729, 89769], // MY Serpentis and HD 168112 in NGC 6604, and CV Serpentis
  'Sh2-101': [98418],
  'Sh2-108': [100804], // HD 194839
  'Sh2-129': [104883], // V420 Cephei
  'Sh2-132': [109996, 110362], // in Cepheus OB1
  'Sh2-134': [108925],
  'Sh2-142': [112470], // DH Cephei
  'Sh2-155': [113218, 113301],
  'Sh2-157': [114685, 114695, 114791], // the last is WR 157 in Markarian 50
  'Sh2-171': [139, 172, 118113, 118126],
  'Sh2-177': [2644], // ZZ Cassiopeiae
  'Sh2-202': [15063, 15139, 15150, 15584, 15600, 15623, 15981], // in Camelopardalis OB1, the last two are HD 20547 and HD 20959
  'Sh2-230': [25565, 25733, 25906], // IU and LY Aurigae and HD 36212 in Auriga OB1
  'Sh2-232': [26889, 26902], // HD 37737, HD 37767
  'Sh2-236': [25103],
  'Sh2-249': [29979, 30015, 30049], // the last one is 12 Geminorum
  'Sh2-252': [29216], // HD 42088
  'Sh2-264': [26176, 26212], // Phi1 Orionis and HD 36895 in the cluster around Lambda Orionis
  'Sh2-279': [26237], // 42 Orionis
  'Sh2-284': [32327],
  'Sh2-292': [34116], // HD 53367
  'Sh2-293': [33868], // GU Canis Majoris
  'Sh2-295': [33953], // FZ Canis Majoris
  // V569 Monocerotis, FN Canis Majoris, HD 54662, HD 54879: Fernandes and others 2019; three that Gaia puts there within its errors; and the last
  // one, Z Canis Majoris, a newborn pair that Gaia cannot measure because of the glowing gas around it
  'Sh2-296': [34297, 34234, 34301, 34536, 34612, 33979, 34133, 34395, 34042],
  'Sh2-297': [34178],
  'Sh2-310': [35415, 35412, 35625], // Tau and 29 Canis Majoris, HD 57616
  'Sh2-311': [38430], // V402 Puppis
  'rho-oph': [80461], // Rho Ophiuchi D, HD 147888
  IC4592: [79374], // Nu Scorpii
  vdB31: [22925], // SU Aurigae
  'red-rectangle': [30089],
  'HII348.691-00.826': [84716], // WR 89 in Havlen-Moffat 1
  'HII080.079+02.145': [100987],
  'Alpha Persei Cluster': [15863], // Mirfak
  'Southern Pleiades': [52419], // Theta Carinae
  'Ptolemy Cluster': [87472, 87516, 87569, 87616],
  'NGC 6231': [82676],
  'NGC 6193': [81702], // HD 150136
  'NGC 1502': [19270], // SZ Camelopardalis
  'NGC 1980': [26197, 26199],
};

/**
 * Stars that Hipparcos has not seen and that are only numbers among the millions of Gaia, though they light a nebula: [number of Gaia, name,
 * nebula, type, [what is told, how notable]]. They stand where it stands.
 */
export const LIGHTS = [
  ['4066021251120282496', 'Herschel 36', 'M8', 'O7V', ['The star that makes the brightest part of the Lagoon Nebula glow.', 34]],
  [
    '3219148876788465024',
    'HD 38563 N',
    'M78',
    'B2',
    ['One of the two stars that light up the dust of Messier 78. They are hardly born.', 32],
  ],
  [
    '3219148876788783488',
    'HD 38563 S',
    'M78',
    'B5',
    ['One of the two stars that light up the dust of Messier 78. They are hardly born.', 30],
  ],
  ['6114205804964036352', 'CD-39 8581 B', 'NGC5367', 'B'],
  ['5973104683194015360', 'CD-38 11636 B', 'Sh2-3', 'O8V'],
  ['6245698187231874816', 'Nu Scorpii C', 'IC4592', 'B8V'],
  ['2218012096241598976', 'V361 Cephei', 'NGC7129', 'B3V'],
  ['2061381102909847296', 'HD 228789', 'vdB130', 'B'],
  [
    '2014149897293278848',
    'BD+60 2522',
    'NGC7635',
    'O6.5III', // Sota and others 2011
    ['The hot star whose wind has blown the Bubble Nebula into the gas around it.', 34],
  ],
];

/** Great ones that an exploded star has left: they shine by themselves, and hot stars in front of them and behind them mean nothing. */
export const BURST = ['M1', 'NGC6992', 'cas-a', 'vela-snr', 'SN1987A', 'tycho-snr', 'kepler-snr', 'SN1006', 'IC443', 'Simeis147'];

/**
 * Stars of MOVED that stand where their cloud or cluster stands although Gaia's measure of them is more than two and a half times its error off,
 * or a little beside it on the sky: number of Hipparcos -> why. All others like that stay where they have been measured.
 */
export const DESPITE = {
  81702: 'HD 150136: three stars of type O close together, the brightest light of NGC 6193', // Mahy and others 2012
  86011: 'HD 159176: a close pair of type O in the very middle of NGC 6383, which makes its cloud glow',
  87472: 'HD 162587: moves with the Ptolemy Cluster to a tenth of a thousandth of a second of arc a year',
  93449: 'R Coronae Australis: lights the small cloud NGC 6729 beside NGC 6726, a part of the same dust',
};

/**
 * Stars that stand in front of a cloud or behind it: nebula -> numbers of Hipparcos, or what else they are called. Those whose own measure speaks
 * clearly against the distance of the cloud need not stand here. The builder stops at every other one that it finds in a cloud in our sky and
 * away from it in space, so that somebody looks at it, and it stops when one here is not needed. What its parallax allows to be in the cloud,
 * and no other reason speaks against, went into MOVED.
 */
export const PASSING = {
  M20: [88396],
  M42: [26197, 26199, 26241], // in NGC 1980, just south of it
  pillars: [89743, 89750], // in the Eagle Nebula around them
  // a shell around half of Orion: Eta Orionis, Alnilam and others shine before it and behind it
  'barnards-loop': [24847, 25028, 25281, 26311, 26439],
  // dark dust, which no star of its own lights: Theta2 Crucis and Acrux are only in the same direction
  coalsack: [58867, 60718],
  // Alniyat is measured by its orbit, 22 Scorpii by Gaia: both belong to the same family of stars as Rho Ophiuchi, before and behind the dust
  'rho-oph': [80112, 80815],
  IC2118: [23364], // Psi Eridani: inside of the dust it would make it glow far more than Rigel does
  IC1396: [107123], // HD 239738 moves ten kilometres a second against the others
  NGC2024: [26727], // Alnitak: the Flame Nebula has a hidden star of its own
  NGC2237: [31305],
  NGC7000: [103007, 103355, 103371], // lit by a star behind dust: Comeron and Pasquali 2005
  IC2944: [56331, 56561], // the second is Lambda Centauri
  IC4605: [80804], // HD 148579; the nebula belongs to 22 Scorpii
  IC4628: [82767],
  IC5070: [103007],
  'Sh2-7': [77859],
  'Sh2-10': [84655],
  'Sh2-17': ['host:Pistol Star'],
  'Sh2-28': ['gaia:4069167258796371712'], // WR 104
  'Sh2-50': [90267],
  'Sh2-86': [96990],
  // Cygnus X: Gamma Cygni and the association Cygnus OB1 stand before the clouds, others behind them
  'Sh2-108': [100069, 100391, 100453, 100542, 100557, 'gaia:2061381102909847296'], // the last one, HD 228789, lights vdB 130
  // eighteen degrees of the Milky Way: what shines in this direction belongs to many groups, and nothing ties these to the gas
  'Sh2-109': [
    99231, 99283, 99649, 100069, 100135, 100542, 100912, 101425, 102722, 102724, 102754, 102827, 103007, 103355, 103632,
  ],
  'Sh2-126': [111546, 111683], // both in Lacerta OB1, behind the cloud
  'Sh2-161': [114815, 114817, 114904, 'gaia:2014960718396556160'], // the last one lights NGC 7538
  'Sh2-171': [118192], // it runs through the sky with 160 kilometres a second and only passes
  'Sh2-185': [5100],
  'Sh2-202': [15941],
  'Sh2-205': [18151],
  'Sh2-230': [25943], // HD 36280
  'Sh2-245': [18957], // 40 Tauri, which Hipparcos and Gaia both put a hundred parsecs before the cloud
  'Sh2-296': [34325, 34574],
  'Sh2-303': [33316],
  // eight degrees wide and lit by NGC 2362 in its middle. FU, Omicron2 and 27 Canis Majoris and others stand before it, a few at its near edge
  'Sh2-310': [33721, 33977, 34041, 34360, 34478, 34981, 35553, 35773, 35800, 35886, 36096],
  vdB48: [26500], // HD 37371, beside HD 37370 that lights it
  'PNG075.9+11.6': ['gaia:2125896459478159360'],
  'PNG238.0+34.8': [47369],
  'HII058.769+00.648': [96623],
  'HII075.842+00.404': [100404], // BC Cygni in Berkeley 87
  'HII077.402+00.841': [100391, 100484, 100557],
  'HII078.714+03.115': [100069],
  'HII080.307+00.721': [101425], // in Cygnus OB2
  'HII080.362+01.212': [101425],
  'HII080.079+02.145': [100912],
  'HII081.452+00.594': [101832],
  'HII295.163-00.675': [57175],
  'HII333.093+01.966': [79279],
};

/** Entries that are something that is there under another number: they only hand on their name. */
export const SAME = {
  'Sh2-8': 'NGC6334',
  'Sh2-11': 'NGC6357',
  'Sh2-25': 'M8',
  'Sh2-30': 'M20',
  'Sh2-45': 'M17',
  'Sh2-49': 'M16',
  'Sh2-244': 'M1',
  'Sh2-273': 'NGC2264',
  'Sh2-277': 'NGC2024',
  'Sh2-298': 'NGC2359',
  'Sh2-274': 'PNG205.1+14.2',
  'Sh2-91': 'SNRG065.3+05.7',
  'Sh2-94': 'SNRG065.3+05.7',
  'Sh2-96': 'SNRG065.3+05.7',
  'Sh2-221': 'SNRG160.9+02.6',
  'Sh2-229': 'IC405', // the place that Sharpless gives is a sixth of a degree away
  'Sh2-224': 'SNRG166.0+04.3',
  NGC1491: 'Sh2-206',
  NGC6820: 'Sh2-86',
  NGC2818A: 'NGC2818',
  vdB66: 'NGC2149',
  vdB75: 'IC444',
  'Sh2-238': 'NGC1555',
  'HII294.793-01.330': 'IC2944',
  'SNRG263.9-03.3': 'vela-snr',
  C99: 'coalsack',
  NGC2238: 'NGC2237',
  NGC2239: 'NGC2237',
  NGC2246: 'NGC2237',
  NGC6530: 'M8',
  NGC6974: 'NGC6992',
  NGC6979: 'NGC6992',
  IC1340: 'NGC6992',
  NGC6165: 'NGC6164',
  NGC6727: 'NGC6726',
  NGC3579: 'NGC3576',
  NGC3581: 'NGC3576',
  NGC3582: 'NGC3576',
  NGC3584: 'NGC3576',
  NGC3586: 'NGC3576',
  NGC1975: 'Sh2-279',
  NGC1973: 'Sh2-279',
  NGC7538: 'Sh2-158',
  'HII111.543+00.775': 'Sh2-158',
  'HII111.567+00.751': 'Sh2-158',
  IC1470: 'Sh2-156',
  IC2162: 'Sh2-255',
  NGC2175: 'Sh2-252',
  IC2159: 'Sh2-252',
  NGC7822: 'Sh2-171',
  NGC2467: 'Sh2-311',
  NGC1624: 'Sh2-212',
  NGC6823: 'Sh2-86',
  NGC6847: 'Sh2-97',
  NGC6857: 'Sh2-100',
  'Sh2-99': 'Sh2-100',
  'HII070.329+01.589': 'Sh2-100',
  'HII105.635+00.345': 'Sh2-138',
  NGC6997: 'NGC7000',
  IC466: 'Sh2-288',
  IC1283: 'Sh2-37',
  IC2948: 'IC2944',
  IC5132: 'NGC7129',
  IC5133: 'NGC7129',
  IC5134: 'NGC7129',
  vdB146: 'NGC7129',
  'HII105.401+09.886': 'NGC7129',
  vdB28: 'NGC1555',
  vdB33: 'NGC1788',
  vdB36: 'IC2118', // lit by Rigel
  vdB100: 'IC4592',
  vdB118: 'NGC6589',
  'HII133.678+01.212': 'HII133.712+01.221',
  'HII133.739+01.186': 'HII133.712+01.221',
  'HII208.921-19.268': 'M42',
  'HII286.260-00.155': 'IC2599',
  'HII291.614-00.525': 'NGC3603',
  'HII295.015-01.861': 'IC2944',
};

/** What the catalogue of pulsars calls remnants and clusters -> what they are called here. A pulsar -> '': not from the remnant that it says. */
export const HOME = {
  S147: 'Simeis 147',
  Crab: 'Crab Nebula',
  Vela: 'Vela Remnant',
  'RX_J0852.0-4622': 'G266.2-1.2',
  'G106.6+2.9': 'G106.3+2.7',
  'G327.24-0.13': 'G327.2-0.1',
  Terzan_6: 'Ter 6',
  MT91_213: 'Cyg OB2', // the star that J2032+4127 circles
  'J0633+0632': '', // it moves away from the Rosette Nebula, not from the Monoceros remnant: Danilenko and others 2020
};

/** Right ascensions with a slip in the catalogue of pulsars, as the names of the pulsars and the places of their neighbours show. */
export const SLIPS = { 'J0514-4002E': '05:14:06.7', 'J1431-6328': '14:31:21.23' };

/** Kiloparsecs, where the catalogue's choice is older than its own measurement: the parallax of Shamohammadi and others 2024. */
export const NEARER = { 'J2322-2650': 0.77 };

/** Where the place in the catalogue is too rough: these are thrown off by a star, WR 124 and HD 148937, which stands in the middle. */
export const PLACES = { 'Sh2-80': [287.8786, 16.8606], NGC6164: [248.4683, -48.1112] };

/** Names of clusters that were found by looking into known nebulae: Dutra and Bica 2001, Bica and others 2003, Dutra and others 2003. */
export const EMBEDDED = /^(DBSB|BDSB|DB2001|CBJC|IRAS|W|Sh2) ?\d/;

/**
 * Other young clusters and the nebula that they are in and mostly light. When Gaia does not confirm the distance of the cluster in the
 * catalogue of Kharchenko and others 2013, it stands where the nebula stands.
 */
export const MEMBERS = {
  'NGC 7538': 'Sh2-158',
  'NGC 2175': 'Sh2-252',
  'NGC 2183': 'NGC2183',
  'NGC 2467': 'Sh2-311',
  'NGC 2467-east': 'Sh2-311',
  'Haffner 18': 'Sh2-311',
  'Haffner 19': 'Sh2-311',
  'NGC 1624': 'Sh2-212',
  'NGC 1893': 'Sh2-236',
  'NGC 6383': 'Sh2-12',
  'NGC 6604': 'Sh2-54',
  'NGC 6823': 'Sh2-86',
  'Berkeley 59': 'Sh2-171',
  'Cep OB4': 'Sh2-171',
  'Berkeley 90': 'Sh2-115',
  'Dolidze 25': 'Sh2-284',
  'Markarian 50': 'Sh2-157',
  'Mayer 1': 'Sh2-173',
  'SBB 2': 'Sh2-132',
  'Stock 8': 'Sh2-234',
  'Stock 18': 'Sh2-170',
  'vdBergh 92': 'Sh2-296',
  'vdBergh-Hagen 121': 'IC2944',
  'vdBergh-Hagen 205': 'IC4628',
  'IC 2948': 'IC2944',
  'IC 5146': 'IC5146',
  'IC 446': 'IC446',
  'Collinder 95': 'IC447',
  'vdBergh 80': 'vdB80',
  'B 30': 'B30',
  'B 35': 'B35',
  'Pismis 24': 'NGC6357',
  'Pismis-Moreno 1': 'Sh2-140',
  'Havlen-Moffat 1': 'HII348.691-00.826',
  'Herbig 1': 'NGC7000', // also CBJC 3b
  'Dolidze 28': 'Sh2-50',
  'Collinder 419': 'HD 193322', // its brightest star
  'Bochum 11': 'NGC3372',
  'Trumpler 15': 'NGC3372',
  'Bochum 10': 'NGC3372',
};

/** Entries that are no nebula of our galaxy: Maffei 1 and 2 are galaxies, the others are clouds in one. */
export const NOT = ['Sh2-191', 'Sh2-197', 'NGC2847', 'IC3329'];

/** Names, a few words and how notable: id -> [name, other names, rank, text] */
export const NAMES = {
  NGC246: ['Skull Nebula', ['Caldwell 56'], 40, 'A bubble around a dying star, with dark patches that look like the holes of a skull.'],
  'Sh2-142': ['Wizard Nebula', [], 40, 'Young stars have hollowed out this cloud. Seen in pictures it looks like a wizard with a pointed hat.'],
  'Sh2-296': ['Seagull Nebula', ['Gum 1'], 40, 'The wings of a huge red gull. The bright knot in its head is a cloud of its own, IC 2177.'],
  NGC2261: ["Hubble's Variable Nebula", ['Caldwell 46'], 42, 'It changes its look within weeks: clouds of dust pass close to the young star R Monocerotis and throw their shadows on it.'],
  NGC1555: ["Hind's Variable Nebula", ['T Tauri Nebula'], 38, 'Dust beside T Tauri, the young star that gave its name to all stars of its kind. It became bright and faint again as the star changed.'],
  NGC1333: ['NGC 1333', ['Embryo Nebula'], 38, 'One of the nearest places where many stars are being born, hardly a million years old. Jets of newborn stars shoot out of the dust.'],
  IC348: ['IC 348', ['Omicron Persei Cloud'], 30, 'Dust lit up by a group of young stars. Some of them are so small that they will never really shine.'],
  'Sh2-279': ['Running Man Nebula', [], 42, 'Dust just north of the Orion Nebula that reflects the blue light of young stars. The dark lanes in it look like a running man.'],
  NGC1980: ['NGC 1980', ['Lower Sword'], 20, ''],
  IC2220: ['Toby Jug Nebula', ['Butterfly Nebula in Carina'], 34, 'A red giant loses its skin. The dust that streams away from it on both sides reflects its light.'],
  NGC2736: ['Pencil Nebula', ["Herschel's Ray"], 38, 'The thin bright edge of the wave that the exploded star in Vela sent out some eleven thousand years ago.'],
  NGC3603: ['NGC 3603', [], 46, 'One of the brightest clouds of the galaxy in which stars are born, lit by a cluster of very heavy stars in its middle.'],
  IC2599: ['Cosmic Cliffs', ['Gabriela Mistral Nebula'], 46, 'The edge of a hollow in the gas, with peaks that are seven light years high. It was in one of the first pictures of the Webb telescope in 2022.'],
  NGC3576: ['Statue of Liberty Nebula', [], 38, 'Loops of glowing gas with a dark figure in the middle that looks like the statue in New York.'],
  NGC6188: ['Fighting Dragons of Ara', ['Rim Nebula'], 40, 'A dark wall of dust whose glowing edge looks like two dragons facing each other.'],
  NGC6164: ["Dragon's Egg Nebula", [], 32, 'Gas that a hot, heavy star with a strong magnetic field has thrown off to both sides.'],
  'Sh2-101': ['Tulip Nebula', [], 40, 'A red flower of gas close to the black hole Cygnus X-1.'],
  'Sh2-155': ['Cave Nebula', ['Caldwell 9'], 38, 'A glowing cloud with a dark cave in it, at the edge of a much larger cloud where stars are born.'],
  'Sh2-308': ['Dolphin Nebula', ['Dolphin Head Nebula'], 38, 'A bubble blown by the wind of the hot star EZ Canis Majoris. It is about 70 thousand years old.'],
  'Sh2-129': ['Flying Bat Nebula', [], 34, 'A wide, faint red cloud. The Squid Nebula glows in its middle.'],
  'Sh2-132': ['Lion Nebula', [], 32, ''],
  'Sh2-313': ['Abell 35', [], 14, ''],
  'Sh2-64': ['Westerhout 40', ['W40'], 24, ''],
  'Sh2-136': ['Ghost Nebula', [], 32, 'Dust with ghostly figures, lit from inside by stars that are just being born.'],
  'Sh2-252': ['Monkey Head Nebula', ['NGC 2174'], 38, 'Seen in pictures the cloud has the profile of a monkey. The young cluster NGC 2175 in its middle makes it glow.'],
  'Sh2-158': ['NGC 7538', [], 34, 'Very heavy stars are being born here. One that still hides in its dust is surrounded by a disc hundreds of times as wide as our solar system.'],
  'Sh2-171': ['NGC 7822', ['Cosmic Question Mark'], 34, 'A wide cloud around the very young cluster Berkeley 59, one of whose stars is among the hottest in our part of the Milky Way.'],
  'Sh2-311': ['NGC 2467', ['Skull and Crossbones Nebula'], 32, 'One hot star lights up most of this cloud. Groups of younger stars stand around it.'],
  'Sh2-3': ['RCW 120', ['Green Ring Nebula', 'Gum 58'], 32, 'An almost perfect ring: the light of one hot star has pushed the gas away on all sides. New stars are being born in the rim.'],
  'HII133.712+01.221': ['Westerhout 3', ['W3', 'W3 Main'], 32, 'Beside the Heart Nebula, and hidden behind dust: one of the closest places where many very heavy stars are being born at once.'],
  NGC7129: ['NGC 7129', [], 32, 'A rosebud of dust around a group of stars that are hardly a million years old.'],
  'Sh2-261': ["Lower's Nebula", [], 24, ''],
  'Sh2-106': ['Snow Angel Nebula', ['Celestial Snow Angel'], 38, 'A very young, heavy star sends gas out to both sides. A ring of dust around its middle gives the cloud the shape of an hourglass.'],
  'Sh2-80': ['M1-67', ['Minkowski 1-67', 'Nebula of WR 124'], 38, 'Gas that the very hot, heavy star WR 124 in its middle has thrown off. It flies apart at more than a hundred thousand kilometres per hour. One day the star will explode.'],
  'Sh2-206': ['Fossil Footprint Nebula', [], 26, ''],
  IC1795: ['Fishhead Nebula', [], 26, ''],
  IC4592: ['Blue Horsehead Nebula', [], 34, 'A wide patch of dust in Scorpius with the head of a horse, blue from the light of the star Nu Scorpii.'],
  IC2631: ['IC 2631', [], 20, ''],
  IC418: ['Spirograph Nebula', ['Raspberry Nebula'], 42, 'A dying star with a small, bright shell full of fine lines, as if drawn with a toy. Where they come from is not known for sure.'],
  'PNG205.1+14.2': ['Medusa Nebula', [], 42, "The faint, torn skin of a dying star. Its threads look like Medusa's hair of snakes."],
  'PNG331.3-12.1': ['Stingray Nebula', [], 38, 'One of the youngest nebulae of its kind: in the 1970s there was only a star, by 1996 the gas around it had lit up. It has been fading ever since.'],
  'PNG075.5+01.7': ['Soap Bubble Nebula', [], 38, 'A round, very thin shell in Cygnus. It is so faint that it was only found in 2008.'],
  'PNG054.2-03.4': ['Necklace Nebula', [], 38, 'A ring with bright knots like the stones of a necklace. Two stars that orbit each other in little more than a day made it.'],
  'PNG164.8+31.1': ['Headphone Nebula', ['Jones-Emberson 1'], 30, ''],
  IC4406: ['Retina Nebula', [], 34, 'A thick ring of gas that we see from the side. Dark threads of dust run across it like the veins of an eye.'],
  NGC6826: ['Blinking Planetary', ['Caldwell 15'], 34, 'In a small telescope it seems to blink: look straight at it and only the star is left, look past it and the cloud comes back.'],
  NGC7662: ['Blue Snowball Nebula', ['Caldwell 22'], 34, ''],
  NGC6369: ['Little Ghost Nebula', [], 34, ''],
  NGC6537: ['Red Spider Nebula', [], 36, 'Hot wind from the star in the middle raises waves in the gas that are a hundred billion kilometres high.'],
  NGC3242: ['Ghost of Jupiter', ["Jupiter's Ghost", 'Caldwell 59'], 36, ''],
  NGC1535: ["Cleopatra's Eye", [], 30, ''],
  NGC1514: ['Crystal Ball Nebula', [], 30, ''],
  NGC40: ['Bow-Tie Nebula', ['Caldwell 2'], 30, ''],
  NGC5189: ['Spiral Planetary Nebula', [], 32, ''],
  NGC7008: ['Fetus Nebula', [], 24, ''],
  NGC6210: ['Turtle Nebula', [], 24, ''],
  'SNRG320.4-01.2': ['Hand of God', ['Cosmic Hand'], 46, 'In X-rays it looks like a hand reaching for the stars. A small pulsar in its palm, only 20 kilometres wide, drives a cloud of 150 light years.'],
  'SNRG039.7-02.0': ['Manatee Nebula', [], 44, 'The remnant of an exploded star, blown up from inside by the jets of SS 433 until it had the shape of a sea cow.'],
  'SNRG260.4-03.4': ['Puppis A', [], 40, ''],
  'SNRG027.4+00.0': ['Kes 73', [], 30, 'What is left of a star that exploded about two thousand years ago. In its middle sits the magnetar 1E 1841-045.'],
  'SNRG266.2-01.2': ['Vela Junior', [], 36, 'A young remnant that hides behind the much larger one in Vela. It was only found in 1998, in X-rays.'],
  B59: ['Pipe Nebula', ['Barnard 77', 'Barnard 78', 'Mouthpiece of the Pipe'], 42, 'A dark cloud in the shape of a pipe in front of the bright middle of the Milky Way. This is its mouthpiece, where stars are being born; the bowl is Barnard 78.'],
  B72: ['Snake Nebula', [], 38, 'A dark band in the shape of an S that winds across the stars of Ophiuchus.'],
  B68: ['Barnard 68', ['Black Cloud'], 38, 'A small cloud so thick that no star shines through. Inside it is colder than almost anywhere else. It may soon fall in and become a star.'],
  B86: ['Ink Spot Nebula', [], 32, 'A black spot in the middle of one of the densest fields of stars in our sky.'],
  B87: ["Parrot's Head Nebula", [], 24, ''],
  B142: ["Barnard's E", ['E Nebula'], 24, ''],
  B150: ['Seahorse Nebula', [], 28, ''],
  NGC2080: ['Ghost Head Nebula', [], 26, ''],
}; // prettier-ignore

/**
 * Neutron stars that beat in X-rays and are in none of the catalogues: [name, other names, right ascension, declination, parsecs or HD number of
 * the star that they circle, seconds of a turn, slowing, bits as in milkyway.mjs]
 */
export const BEATS = [
  ['Hercules X-1', ['Her X-1', 'HZ Herculis'], 254.457546, 35.342358, 6100, 1.2377, 0, 1], // Leahy and Abdallah 2014
  ['Vela X-1', ['4U 0900-40'], 135.52856, -40.55465, 'HD 77581', 283.5, 0, 1], // Kretschmar and others 2021
];
/**
 * Clouds of Sharpless that are the shed skins of dying stars, though Chornay and Walton do not have them. The same old catalogue also counts
 * 80 (the gas of a Wolf-Rayet star), 128 (a cloud where stars are born) and 313 (gas that was there before), which newer work has taken out.
 */
export const SKINS = [68, 179];
/** Magnetars without a distance, or with a better one, in the catalogue of pulsars: name there -> [parsecs, other names] */
export const MAGNETARS = {
  'J1935+2154': [6600, ['SGR 1935+2154']], // Zhou and others 2020
  'J1818-1607': [4800, ['Swift J1818.0-1607', 'Swift J1818']],
};

/** Nebulae that are in none of the catalogues: [id, name, other names, kind, right ascension, declination, parsecs, radius in parsecs, rank, text] */
export const MORE = [
  ['egg', 'Egg Nebula', ['CRL 2688', 'AFGL 2688'], 'planetary', 315.5761, 36.6936, 420, 0.05, 42, 'A star that is just beginning to die. It is hidden behind thick dust, but its light breaks out in beams and lights up the rings that it has shed.'], // Ueta and others 2006
  ['calabash', 'Rotten Egg Nebula', ['Calabash Nebula', 'OH 231.8+4.2'], 'planetary', 115.5701, -14.7145, 1540, 0.22, 40, 'Gas shoots out of a dying star at up to a million kilometres per hour. It holds much sulphur and would smell of rotten eggs.'], // Choi and others 2012
  ['M2-9', 'Twin Jet Nebula', ['Minkowski 2-9', 'Wings of a Butterfly', "Minkowski's Butterfly"], 'planetary', 256.4081, -10.1429, 1300, 0.36, 42, 'Two stars that circle each other shaped these two long wings of gas. A slow light wanders over them, like that of a lighthouse.'], // Corradi and others 2011
  ['M1-92', "Minkowski's Footprint", ['Minkowski 1-92'], 'planetary', 294.0788, 29.5472, 2500, 0.08, 28, ''], // Trammell and Goodrich 1996
  ['red-rectangle', 'Red Rectangle Nebula', ['HD 44179'], 'planetary', 94.9926, -10.6374, 710, 0.08, 34, 'Not round at all: seen from here it looks like a red ladder. Two stars in the middle, inside a thick ring of dust, drive the gas out in cones.'], // Men'shchikov and others 2002
  ['CRL618', 'Westbrook Nebula', ['CRL 618', 'AFGL 618'], 'planetary', 70.7234, 36.1148, 900, 0.035, 28, ''], // Goodrich 1991
  ['Ou4', 'Squid Nebula', ['Ou 4'], 'planetary', 317.951, 59.987, 810, 8.3, 38, 'A blue cloud in the shape of a squid, about fifty light years long. It is so faint that it was only found in 2011. Gas from three hot stars inside the Flying Bat Nebula probably made it.'], // Acker and others 2012
  ['gum', 'Gum Nebula', ['Gum 12'], 'remnant', 128.5, -42.5, 450, 145, 36, 'A huge, faint bubble that covers forty degrees of the southern sky. Probably stars that exploded about a million years ago blew it up. The Vela remnant lies inside.'], // Woermann and others 2001
  ['NGC604', 'NGC 604', [], 'hii', 23.6383, 30.785, 859000, 230, 46, 'One of the largest places anywhere near us where stars are born: a cloud in the Triangulum Galaxy, forty times as wide as the Orion Nebula, with more than 200 hot stars.'],
]; // prettier-ignore
