// Names of stars from the letters and numbers in the catalogues. Used by stars.mjs.
export const GREEK = {
  Alp: 'Alpha',
  Bet: 'Beta',
  Gam: 'Gamma',
  Del: 'Delta',
  Eps: 'Epsilon',
  Zet: 'Zeta',
  Eta: 'Eta',
  The: 'Theta',
  Iot: 'Iota',
  Kap: 'Kappa',
  Lam: 'Lambda',
  Mu: 'Mu',
  Nu: 'Nu',
  Xi: 'Xi',
  Omi: 'Omicron',
  Pi: 'Pi',
  Rho: 'Rho',
  Sig: 'Sigma',
  Tau: 'Tau',
  Ups: 'Upsilon',
  Phi: 'Phi',
  Chi: 'Chi',
  Psi: 'Psi',
  Ome: 'Omega',
};
// The constellations: short form, Latin name, the form that means "of …"
export const CON = Object.fromEntries(
  `And Andromeda Andromedae|Ant Antlia Antliae|Aps Apus Apodis|Aqr Aquarius Aquarii|Aql Aquila Aquilae|Ara Ara Arae|Ari Aries Arietis|Aur Auriga Aurigae|Boo Boötes Boötis|Cae Caelum Caeli|Cam Camelopardalis Camelopardalis|Cnc Cancer Cancri|CVn Canes_Venatici Canum_Venaticorum|CMa Canis_Major Canis_Majoris|CMi Canis_Minor Canis_Minoris|Cap Capricornus Capricorni|Car Carina Carinae|Cas Cassiopeia Cassiopeiae|Cen Centaurus Centauri|Cep Cepheus Cephei|Cet Cetus Ceti|Cha Chamaeleon Chamaeleontis|Cir Circinus Circini|Col Columba Columbae|Com Coma_Berenices Comae_Berenices|CrA Corona_Australis Coronae_Australis|CrB Corona_Borealis Coronae_Borealis|Crv Corvus Corvi|Crt Crater Crateris|Cru Crux Crucis|Cyg Cygnus Cygni|Del Delphinus Delphini|Dor Dorado Doradus|Dra Draco Draconis|Equ Equuleus Equulei|Eri Eridanus Eridani|For Fornax Fornacis|Gem Gemini Geminorum|Gru Grus Gruis|Her Hercules Herculis|Hor Horologium Horologii|Hya Hydra Hydrae|Hyi Hydrus Hydri|Ind Indus Indi|Lac Lacerta Lacertae|Leo Leo Leonis|LMi Leo_Minor Leonis_Minoris|Lep Lepus Leporis|Lib Libra Librae|Lup Lupus Lupi|Lyn Lynx Lyncis|Lyr Lyra Lyrae|Men Mensa Mensae|Mic Microscopium Microscopii|Mon Monoceros Monocerotis|Mus Musca Muscae|Nor Norma Normae|Oct Octans Octantis|Oph Ophiuchus Ophiuchi|Ori Orion Orionis|Pav Pavo Pavonis|Peg Pegasus Pegasi|Per Perseus Persei|Phe Phoenix Phoenicis|Pic Pictor Pictoris|Psc Pisces Piscium|PsA Piscis_Austrinus Piscis_Austrini|Pup Puppis Puppis|Pyx Pyxis Pyxidis|Ret Reticulum Reticuli|Sge Sagitta Sagittae|Sgr Sagittarius Sagittarii|Sco Scorpius Scorpii|Scl Sculptor Sculptoris|Sct Scutum Scuti|Ser Serpens Serpentis|Sex Sextans Sextantis|Tau Taurus Tauri|Tel Telescopium Telescopii|Tri Triangulum Trianguli|TrA Triangulum_Australe Trianguli_Australis|Tuc Tucana Tucanae|UMa Ursa_Major Ursae_Majoris|UMi Ursa_Minor Ursae_Minoris|Vel Vela Velorum|Vir Virgo Virginis|Vol Volans Volantis|Vul Vulpecula Vulpeculae`
    .split('|')
    .map(l => l.split(' ').map(w => w.replace('_', ' ')))
    .map(([id, name, of]) => [id, { name, of }]),
);
const UP = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** All names of a star of the HYG catalogue, the best one first. */
export function names(s) {
  const of = CON[s.con]?.of,
    out = [];
  if (s.proper) out.push(s.proper);
  if (s.bayer && of) {
    const [letter, no] = s.bayer.split('-'),
      word = GREEK[letter] || letter,
      tail = s.part ? ' ' + s.part : '';
    out.push(`${word}${no ? UP[no] : ''} ${of}${tail}`);
    if (no) out.push(`${word} ${no} ${of}`);
    if (tail) out.push(`${word} ${of}`);
  }
  if (s.flam && of) out.push(`${s.flam} ${of}${s.part && !s.bayer ? ' ' + s.part : ''}`);
  if (s.var && of && !GREEK[s.var]) out.push(`${s.var} ${of}`);
  if (s.gl) out.push(s.gl.replace(/^(Gl|GJ|NN)\s*/, 'Gliese ').replace(/(\d)([A-Z])$/, '$1 $2'));
  if (s.hr) out.push('HR ' + s.hr);
  if (s.hd) out.push('HD ' + s.hd);
  return [...new Set(out)];
}
