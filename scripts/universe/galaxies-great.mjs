// The largest things there are, by hand: clusters, superclusters, voids, lenses, the most distant galaxies, and where telescopes looked longest.
// [id, name, other names, kind, right ascension, declination, 'z' redshift or 'd' megaparsecs, radius in megaparsecs, rank, text]
// The id is the thing's own in the whole universe: Hyperion alone is a moon of Saturn (tests/universe-search.test.mjs looks for doubles).
// Places: NED and SIMBAD, or the papers named in docs/universe/galaxies.md. The edges of walls and voids are a matter of taste; sizes are rough.
const c = 'galaxy-cluster',
  s = 'structure',
  v = 'void',
  l = 'lens',
  g = 'early',
  f = 'field';
// prettier-ignore
export const GREAT = [
  ['LocalGroup', 'Local Group', [], c, 10.68, 41.27, { d: 0.39 }, 1.1, 84, 'Our own small group: the Milky Way, Andromeda, Triangulum and more than a hundred dwarfs. In some billion years its large galaxies may become one.'],
  ['M81Group', 'M81 Group', [], c, 148.9, 69.1, { d: 3.6 }, 0.5, 40, 'One of the closest groups, around the pair M81 and M82.'],
  ['CenAGroup', 'Centaurus A Group', ['M83 Group'], c, 202, -41, { d: 4.1 }, 0.9, 40, 'A neighbour group in two halves, one around Centaurus A and one around M83.'],
  ['SculptorGroup', 'Sculptor Group', [], c, 11.9, -25.3, { d: 3.5 }, 0.9, 38, 'A loose string of spirals near the south pole of our galaxy.'],
  ['LeoTriplet', 'Leo Triplet', ['M66 Group'], c, 170.1, 13.2, { d: 10.4 }, 0.25, 42, 'M65, M66 and NGC 3628, three spirals that pull at each other.'],
  ['VirgoCluster', 'Virgo Cluster', ['Virgo I Cluster'], c, 187.7, 12.39, { d: 16.5 }, 2.2, 92, 'The closest large cluster: more than a thousand galaxies around M87. Its weight slows down even our own galaxy on its way outwards.'],
  ['FornaxCluster', 'Fornax Cluster', ['Abell S373'], c, 54.62, -35.45, { d: 19.8 }, 0.9, 66, 'A compact, rich cluster in the south, with the great barred spiral NGC 1365 at its edge.'],
  ['AntliaCluster', 'Antlia Cluster', ['Abell S636'], c, 157.5, -35.3, { d: 40.7 }, 0.7, 48, 'The third closest cluster, around two giant ellipticals.'],
  ['CentaurusCluster', 'Centaurus Cluster', ['Abell 3526'], c, 192.2, -41.31, { d: 43 }, 1.1, 58, 'Two clusters that are falling into each other.'],
  ['HydraCluster', 'Hydra Cluster', ['Abell 1060'], c, 159.18, -27.53, { d: 53 }, 1.2, 58, 'About 150 bright galaxies around two giants.'],
  ['NormaCluster', 'Norma Cluster', ['Abell 3627'], c, 243.9, -60.91, { d: 69 }, 1.6, 64, 'As heavy as the Coma Cluster, but behind the dust of the Milky Way. It lies near the place that everything around us falls to.'],
  ['PerseusCluster', 'Perseus Cluster', ['Abell 426'], c, 49.95, 41.51, { d: 73 }, 1.9, 80, 'Thousands of galaxies in gas of 50 million degrees. Its central black hole sends sound waves through that gas, far too deep to hear.'],
  ['ComaCluster', 'Coma Cluster', ['Abell 1656'], c, 194.95, 27.98, { d: 99 }, 2.4, 84, 'More than a thousand galaxies, nearly all of them old. Here Fritz Zwicky noticed in 1933 that something unseen must hold them together: dark matter.'],
  ['LeoCluster', 'Leo Cluster', ['Abell 1367'], c, 176.12, 19.84, { d: 95 }, 1.5, 54, 'A young cluster, still rich in spirals, joined to the Coma Cluster by a bridge of galaxies.'],
  ['HerculesCluster', 'Hercules Cluster', ['Abell 2151'], c, 241.31, 17.75, { z: 0.0366 }, 1.6, 60, 'Many spirals and collisions: a cluster that is still being put together.'],
  ['A2199', 'Abell 2199', [], c, 247.16, 39.55, { z: 0.0302 }, 1.5, 44, 'A calm cluster around the giant NGC 6166.'],
  ['A2029', 'Abell 2029', [], c, 227.73, 5.74, { z: 0.0773 }, 2.1, 46, 'One of the most settled clusters known, around the huge galaxy IC 1101.'],
  ['A2142', 'Abell 2142', [], c, 239.58, 27.23, { z: 0.0909 }, 2.2, 46, 'Two clusters in the middle of a crash that heats their gas to over 100 million degrees.'],
  ['OphiuchusCluster', 'Ophiuchus Cluster', [], c, 258.11, -23.37, { z: 0.028 }, 2.1, 48, 'Behind the middle of the Milky Way. A black hole here once blew a hole into the hot gas that is over a million light years wide.'],
  ['A1689', 'Abell 1689', [], c, 197.87, -1.34, { z: 0.1832 }, 2.3, 58, 'So heavy that it bends the light of galaxies far behind it into long arcs.'],
  ['A2218', 'Abell 2218', [], c, 248.97, 66.21, { z: 0.1756 }, 1.9, 56, 'Famous for the thin arcs around it: galaxies far behind, stretched by its gravity.'],
  ['A370', 'Abell 370', [], c, 39.97, -1.58, { z: 0.375 }, 2.1, 52, 'Where the first giant arc of bent light was seen, nicknamed the Dragon.'],
  ['A2744', "Pandora's Cluster", ['Abell 2744'], c, 3.58, -30.39, { z: 0.308 }, 2.1, 62, 'At least four clusters that ran into one another. It serves as a natural telescope for some of the first galaxies.'],
  ['A520', 'Abell 520', ['Train Wreck Cluster'], c, 73.54, 2.92, { z: 0.199 }, 1.7, 44, 'The leftovers of a crash of clusters, with galaxies, gas and dark matter pulled apart.'],
  ['BulletCluster', 'Bullet Cluster', ['1E 0657-56'], c, 104.65, -55.95, { z: 0.296 }, 2.1, 72, 'A small cluster shot through a large one. The gas stayed behind, but most of the weight moved on: the clearest sign of dark matter.'],
  ['ElGordo', 'El Gordo', ['ACT-CL J0102-4915'], c, 15.72, -49.25, { z: 0.87 }, 2.1, 68, 'The Fat One: the heaviest cluster known from such an early time, two thousand trillion Suns, and a collision as well.'],
  ['PhoenixCluster', 'Phoenix Cluster', ['SPT-CL J2344-4243'], c, 356.18, -42.72, { z: 0.597 }, 2.0, 66, 'Its middle galaxy makes hundreds of new stars a year, because the hot gas around it cools faster than its black hole can heat it.'],
  ['SMACS0723', 'SMACS J0723.3-7327', ["Webb's First Deep Field"], c, 110.83, -73.45, { z: 0.388 }, 1.7, 60, 'The cluster in the first deep picture of the Webb telescope, shown in July 2022.'],
  ['MACSJ0416', 'MACS J0416.1-2403', ['Christmas Tree Cluster'], c, 64.04, -24.07, { z: 0.396 }, 1.7, 46, 'Two clusters shortly before their crash. Behind them single stars flicker, enlarged thousands of times by bent light.'],
  ['MACSJ0717', 'MACS J0717.5+3745', [], c, 109.39, 37.75, { z: 0.546 }, 2.1, 44, 'Four clusters running into each other, among the most tangled known.'],
  ['MACSJ1149', 'MACS J1149.5+2223', [], c, 177.4, 22.4, { z: 0.544 }, 1.9, 48, 'Its gravity showed the same exploding star several times, once just as predicted, and a single blue star called Icarus.'],
  ['ToothbrushCluster', 'Toothbrush Cluster', ['1RXS J0603.3+4214'], c, 90.8, 42.2, { z: 0.225 }, 1.8, 40, 'A shock wave six million light years long glows in radio waves in the shape of a toothbrush.'],
  ['MarkarianChain', "Markarian's Chain", ["Markarian's Chain of galaxies"], c, 186.95, 13.13, { d: 16.5 }, 0.24, 62, 'A bent row of galaxies in the Virgo Cluster with M84 and M86 at one end, a favourite of people with small telescopes. At least seven of them move together.'],
  ['MusketBall', 'Musket Ball Cluster', ['DLSCL J0916.2+2951'], c, 139.05, 29.85, { z: 0.53 }, 1.3, 36, 'Like the Bullet Cluster, but older and slower.'],

  ['Laniakea', 'Laniakea', ['Laniakea Supercluster', 'Local Supercluster'], s, 201, -47, { d: 48 }, 80, 90, 'Our home among the galaxies: about a hundred thousand of them, over 500 million light years, all flowing towards the same middle. The name is Hawaiian for immeasurable heaven.'],
  ['VirgoSupercluster', 'Virgo Supercluster', [], s, 187, 10, { d: 13 }, 16, 58, 'A flat arm of Laniakea with the Virgo Cluster in its middle and the Local Group near its edge.'],
  ['GreatAttractor', 'Great Attractor', [], s, 200.8, -53.4, { d: 65 }, 12, 70, 'Our galaxy and all around it fall this way at some 600 km a second. Much of it hides behind the Milky Way.'],
  ['DipoleRepeller', 'Dipole Repeller', [], v, 337, 36, { d: 220 }, 45, 50, 'An emptier part of space. Since there is little there to pull us back, it looks as if it pushes us away.'],
  ['PerseusPisces', 'Perseus-Pisces Supercluster', [], s, 27, 36, { d: 71 }, 45, 68, 'A long wall of clusters across the northern sky, with a great empty region in front of it.'],
  ['HydraCentaurus', 'Hydra-Centaurus Supercluster', [], s, 177, -37, { d: 48 }, 25, 48, 'The closest large neighbour of our own supercluster, and like it a part of Laniakea.'],
  ['PavoIndus', 'Pavo-Indus Supercluster', [], s, 304, -58, { d: 62 }, 25, 40, 'A southern part of Laniakea.'],
  ['ComaWall', 'Great Wall', ['CfA2 Great Wall', 'Coma Wall'], s, 200, 29, { d: 105 }, 100, 66, 'The first of the walls to be found, in 1989: a sheet of galaxies about 500 million light years long with the Coma Cluster in it.'],
  ['ShapleySupercluster', 'Shapley Supercluster', ['Shapley Concentration'], s, 201.98, -31.49, { z: 0.048 }, 32, 74, 'The densest gathering of matter in our part of the universe, with more than twenty rich clusters.'],
  ['HerculesSupercluster', 'Hercules Superclusters', [], s, 241, 18, { z: 0.036 }, 40, 46, 'Two superclusters next to each other, joined to the Great Wall.'],
  ['VelaSupercluster', 'Vela Supercluster', [], s, 139, -49, { z: 0.06 }, 45, 44, 'Found only in 2016, since it lies behind the disc of the Milky Way.'],
  ['CoronaBorealisSupercluster', 'Corona Borealis Supercluster', [], s, 230.3, 28.5, { z: 0.073 }, 30, 46, 'A tight group of clusters that will probably fall together for good.'],
  ['HorologiumSupercluster', 'Horologium-Reticulum Supercluster', [], s, 49, -50, { z: 0.063 }, 60, 46, 'One of the largest near us, with over thirty clusters.'],
  ['PiscesCetus', 'Pisces-Cetus Supercluster Complex', [], s, 9, -20, { z: 0.063 }, 75, 44, 'A chain of superclusters about a billion light years long.'],
  ['SouthPoleWall', 'South Pole Wall', [], s, 25, -76, { z: 0.045 }, 100, 60, 'A wall 1.4 billion light years long that was noticed only in 2020: its middle is hidden behind the dust of our own galaxy.'],
  ['SloanGreatWall', 'Sloan Great Wall', [], s, 195, 2.5, { z: 0.073 }, 105, 78, 'A wall of galaxies 1.4 billion light years long, found in the Sloan survey in 2003.'],
  ['Quipu', 'Quipu', ['Quipu Superstructure'], s, 74, -30, { z: 0.043 }, 105, 62, 'The largest structure known in our part of the universe, found in 2025: a chain of 68 clusters, 1.4 billion light years long, with threads hanging from it. The name is that of the knotted cords in which the Incas kept their accounts.'],
  ['Saraswati', 'Saraswati Supercluster', [], s, 354.2, 0.3, { z: 0.28 }, 100, 48, 'More than forty clusters, found by Indian astronomers in 2017.'],
  ['BossGreatWall', 'BOSS Great Wall', [], s, 162, 52, { z: 0.47 }, 135, 50, 'Four superclusters side by side, seen as they were almost five billion years ago.'],
  ['HyperionSupercluster', 'Hyperion Proto-Supercluster', [], s, 150.1, 2.3, { z: 2.45 }, 60, 50, 'A supercluster in the making, seen as it was eleven billion years ago.'],
  ['HugeLQG', 'Huge Large Quasar Group', [], s, 162, 14, { z: 1.27 }, 500, 44, '73 quasars that seem to form a chain four billion light years long. Whether it is more than chance is disputed.'],
  ['GiantArc', 'Giant Arc', [], s, 209, 39, { z: 0.8 }, 500, 42, 'A curved line of galaxies over three billion light years long, seen by the gas in front of quasars. It may be larger than structures should be, or chance.'],
  ['BigRing', 'Big Ring', ['Big Ring on the Sky'], s, 217, 49.5, { z: 0.8 }, 200, 56, 'A ring 1.3 billion light years wide, found in 2024 by the gas in front of quasars. It lies close to the Giant Arc. Whether it is more than chance is disputed.'],
  ['HerculesCoronaWall', 'Hercules-Corona Borealis Great Wall', [], s, 260, 35, { z: 2.0 }, 1500, 52, 'Many gamma-ray bursts seem to come from this part of the sky. If it is one thing it is the largest known, about ten billion light years; many doubt it.'],

  ['LocalVoid', 'Local Void', [], v, 279.5, 18, { d: 23 }, 21, 66, 'Our galaxy stands at the edge of this emptiness and moves away from it.'],
  ['BootesVoid', 'Boötes Void', ['Bootes Void', 'Great Nothing'], v, 222.5, 46, { d: 215 }, 50, 76, 'Some 330 million light years across, with only about sixty galaxies where thousands would be usual.'],
  ['KBCVoid', 'KBC Void', ['Local Hole', 'Keenan-Barger-Cowie Void'], v, 187, 27, { d: 30 }, 300, 60, 'We may live in it ourselves: around us galaxies seem to be a fifth to a half rarer than elsewhere, over two billion light years. It is named after the three astronomers who described it in 2013, and disputed.'],
  ['GiantVoid', 'Giant Void', ['Canes Venatici Supervoid'], v, 195, 38, { z: 0.116 }, 190, 50, 'One of the largest regions known with fewer galaxies than usual, over a billion light years wide.'],
  ['EridanusSupervoid', 'Eridanus Supervoid', ['CMB Cold Spot'], v, 48.8, -19.5, { z: 0.2 }, 220, 56, 'A huge thin region in front of the Cold Spot, a strangely cold place in the oldest light. It explains a part of that cold, not all.'],

  ['EinsteinCross', 'Einstein Cross', ['Q2237+0305'], l, 340.1261, 3.3586, { z: 0.0394 }, 0.011, 74, 'One quasar seen four times: its light comes around this near galaxy on four ways. The quasar itself is about thirty times further away.'],
  ['CosmicHorseshoe', 'Cosmic Horseshoe', ['SDSS J1148+1930'], l, 177.1381, 19.5008, { z: 0.4457 }, 0.03, 66, 'A blue galaxy far behind is bent into an almost complete ring around this heavy red one.'],
  ['TwinQuasar', 'Twin Quasar', ['Q0957+561'], l, 150.3367, 55.8971, { z: 0.355 }, 0.02, 60, 'The first gravitational lens to be found, in 1979. Changes of the quasar show in one picture 14 months later than in the other.'],
  ['CheshireCat', 'Cheshire Cat', ['SDSS J1038+4849'], l, 159.6816, 48.8216, { z: 0.431 }, 0.05, 54, 'Two galaxies for eyes and bent light for a smile.'],
  ['SDP81', 'SDP.81', [], l, 135.7983, 0.6517, { z: 0.2999 }, 0.015, 38, 'An almost perfect ring: a dusty galaxy of the young universe, seen with radio telescopes in finer detail than anything else that far.'],
  ['NGC6505', 'NGC 6505', ["Altieri's Ring"], l, 267.7815, 65.5314, { z: 0.0424 }, 0.03, 48, 'A complete ring of bent light around the middle of a well known galaxy, unnoticed until the Euclid telescope saw it in 2023.'],
  ['ESO325_4', 'ESO 325-4', [], l, 205.8913, -38.1758, { z: 0.034 }, 0.04, 40, 'The closest galaxy whose bent light was used to test Einstein\'s gravity. He was right.'],
  ['Earendel', 'Sunrise Arc', ['WHL0137-LS', 'galaxy of Earendel'], l, 24.3474, -8.4565, { z: 5.93 }, 0.004, 64, 'The galaxy of Earendel, the most distant star ever seen. A cluster in front of it pulls its picture into a long arc and makes that one star thousands of times brighter.'],

  ['MoM-z14', 'MoM-z14', [], g, 150.0933, 2.2732, { z: 14.44 }, 0.0006, 78, 'The most distant galaxy with a sure distance when this was written. Its light left 280 million years after the Big Bang.'],
  ['JADES-GS-z14-0', 'JADES-GS-z14-0', [], g, 53.08294, -27.85563, { z: 14.18 }, 0.0012, 76, 'Surprisingly large and bright for its time, 290 million years after the Big Bang, and already with oxygen from dead stars.'],
  ['JADES-GS-z13-0', 'JADES-GS-z13-0', [], g, 53.14988, -27.7765, { z: 13.2 }, 0.0005, 56, 'It held the record of distance for a year and a half until 2024.'],
  ['GHZ2', 'GLASS-z12', ['GHZ2'], g, 3.498985, -30.324772, { z: 12.34 }, 0.0005, 48, 'Small, very bright and full of extremely hot young stars.'],
  ['Maisie', "Maisie's Galaxy", [], g, 214.943152, 52.942442, { z: 11.4 }, 0.0006, 50, 'One of the first very distant galaxies that the Webb telescope found, named after a daughter of its finder.'],
  ['GN-z11', 'GN-z11', [], g, 189.10604, 62.24204, { z: 10.6 }, 0.0006, 70, 'For years the most distant galaxy known, found with Hubble. A black hole of two million Suns sits in it.'],
  ['MACS0647-JD', 'MACS0647-JD', [], g, 101.982, 70.2436, { z: 10.17 }, 0.0005, 44, 'Seen three times through a lens of gravity. It may be two small galaxies becoming one.'],
  ['UHZ1', 'UHZ1', [], g, 3.567067, -30.377869, { z: 10.07 }, 0.0006, 54, 'Its black hole weighs about as much as all its stars, a hint that the first black holes were born large.'],
  ['EGSY8p7', 'EGSY8p7', ['CEERS-1019'], g, 215.0354, 52.8907, { z: 8.68 }, 0.001, 40, 'It has cleared a bubble in the fog of the young universe.'],
  ['CR7', 'Cosmos Redshift 7', ['CR7'], g, 150.2417, 1.8042, { z: 6.6 }, 0.004, 42, 'Three bright clumps of young stars.'],
  ['Himiko', 'Himiko', [], g, 34.4898, -5.1458, { z: 6.59 }, 0.008, 40, 'A giant cloud of glowing gas around three galaxies, named after a legendary queen of Japan.'],
  ['SPT0418-47', 'SPT0418-47', [], g, 64.6613, -47.8751, { z: 4.225 }, 0.005, 42, 'A calm, turning disc much like the Milky Way, twelve billion years ago, which nobody had expected.'],

  ['HDF', 'Hubble Deep Field', ['HDF-N'], f, 189.2058, 62.2161, { z: 1 }, 1.3, 72, 'In 1995 Hubble looked for ten days at a spot that seemed empty and saw three thousand galaxies. The marker stands at a middle distance.'],
  ['HUDF', 'Hubble Ultra-Deep Field', ['XDF', 'Chandra Deep Field South'], f, 53.1625, -27.7914, { z: 1 }, 1.6, 72, 'Ten thousand galaxies in a spot as wide as a grain of sand held at arm\'s length. The marker stands at a middle distance.'],
  ['COSMOSField', 'COSMOS Field', [], f, 150.1192, 2.2058, { z: 1 }, 40, 44, 'Two million galaxies in a patch as wide as nine full Moons, watched by almost every great telescope.'],
];

/**
 * How long the walls and chains are from end to end, in millions of light years as published. The radius above only says how large the
 * picture is, since most of them are long and thin.
 */
export const LENGTH = {
  Laniakea: 520, // Tully and others 2014, Nature 513, 71
  ComaWall: 500, // Geller and Huchra 1989, Science 246, 897
  VelaSupercluster: 375, // Kraan-Korteweg and others 2017, MNRAS 466, L29
  PiscesCetus: 1000, // Tully 1987, ApJ 323, 1
  SouthPoleWall: 1400, // Pomarede and others 2020, ApJ 897, 133
  SloanGreatWall: 1380, // Gott and others 2005, ApJ 624, 463
  Quipu: 1400, // Boehringer and others 2025, A&A 695, A59
  Saraswati: 650, // Bagchi and others 2017, ApJ 844, 25
  BossGreatWall: 1260, // Lietzen and others 2016, A&A 588, L4
  HyperionSupercluster: 490, // Cucciati and others 2018, A&A 619, A49
  HugeLQG: 4000, // Clowes and others 2013, MNRAS 429, 2910
  GiantArc: 3300, // Lopez and others 2022, MNRAS 516, 1557
  HerculesCoronaWall: 10000, // Horvath and others 2014, A&A 561, L12
};
