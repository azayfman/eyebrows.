// Dutch number plates. The Dutch vehicle office (RDW) gives out what stands in its register, except for the owner. It answers in
// Dutch, so what it says is put into English here.
import { day } from '../core/dom.js';
import { Q } from './ask.js';
import { clean } from './kinds.js';

const words = s => Object.fromEntries(s.split('|').map(x => x.trim().split(': ')));
const TYPE = words(
    `Personenauto: Car|Bedrijfsauto: Van or lorry|Bromfiets: Moped|Motorfiets: Motorcycle|Aanhangwagen: Trailer|
Middenasaanhangwagen: Trailer|Autonome aanhangwagen: Trailer|Land- of bosbouwtrekker: Farm tractor|
Land- of bosb aanhw of getr uitr stuk: Farm trailer|Oplegger: Semi-trailer|Motorrijtuig met beperkte snelheid: Slow vehicle|
Driewielig motorrijtuig: Three-wheeler|Mobiele machine: Working machine|Bus: Bus|Motorfiets met zijspan: Motorcycle with a sidecar`,
  ),
  BODY = words(
    `hatchback: Hatchback|stationwagen: Estate car|MPV: People carrier (MPV)|gesloten opbouw: Closed body|sedan: Saloon|
caravan: Caravan|open wagen: Open body|cabriolet: Convertible|kampeerwagen: Camper|coupe: Coupé|opleggertrekker: Tractor unit|
open laadvloer: Flatbed|veewagen: For livestock|kipper: Tipper|achterwaartse kipper: Tipper|neerklapbare zijschotten: Drop sides|
huifopbouw: Canvas cover|voor vervoer voertuigen: For carrying vehicles|voor vervoer boten: For carrying boats|
gecond. met temperatuurreg.: Cooled body|geconditioneerd voertuig: Cooled body|gecond. zndr temperatuurreg.: Insulated body|
pick-up truck: Pick-up|containercarrier: For containers|afneembare bovenbouw: Body that can be taken off|
voor rolstoelen toegankelijk voertuig: Made for wheelchairs|tankwagen: Tanker|bus: Bus|servicewagen: Service vehicle|
detailhandel/expositiedoel.: For selling or showing things|voertuig met haakarm: With a hook arm|hoogwerker: Lifting platform|
vuilniswagen: Bin lorry|brandweerwagen: Fire engine|straatvgr,reiniger,rioolzgr: Street or drain cleaner|mobiele kraan: Mobile crane|
kraanwagen: Crane lorry|dieplader: Low loader|keetwagen: Site hut|ambulance: Ambulance|lijkwagen: Hearse|
gepantserd voertuig: Armoured vehicle|takelwagen: Breakdown lorry|betonmixer: Concrete mixer`,
  ),
  COLOUR = words(
    `GRIJS: Grey|ZWART: Black|WIT: White|BLAUW: Blue|ROOD: Red|GROEN: Green|BRUIN: Brown|GEEL: Yellow|ORANJE: Orange|BEIGE: Beige|
PAARS: Purple|CREME: Cream|ROSE: Pink|DIVERSEN: Several colours`,
  ),
  FUEL = words(
    `Benzine: petrol|Elektriciteit: electric|Diesel: diesel|LPG: LPG|CNG: natural gas|LNG: natural gas|Alcohol: alcohol|Waterstof: hydrogen`,
  ),
  NONE = /^(?:n\.?v\.?t\.?|niet geregistreerd|niet nader aangeduid|geen verstrekking.*)$/i,
  /** In English, or as it stands there. */
  say = (list, x) => (!x || NONE.test(x) ? '' : list[x] || `${x} (Dutch)`),
  /** "20270526" as a date. */
  date = x => (/^\d{8}$/.test(x || '') ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6)}` : ''),
  // “VOLKSWAGEN” is no abbreviation, “BMW” is one
  calm = s => s.replace(/\p{Lu}{4,}/gu, w => w[0] + w.slice(1).toLowerCase());

const URL = 'https://opendata.rdw.nl/resource/';
/** What the register says about a vehicle, for lookups.js. */
export async function dutchPlate(n, t) {
  const plate = clean('vehicle', n.label),
    q = `.json?kenteken=${Q(plate.replace(/-/g, ''))}`,
    r = (await t.ask('RDW', `${URL}m9d7-ebf2${q}`, { ttl: 36e5 }))?.[0];
  if (!r)
    return {
      note: `The Dutch register does not know ${plate}. Check each letter and digit, and whether the plate is from the Netherlands. A B is easily taken for an 8, and a D for a 0. Scrapped vehicles may be missing.`,
    };
  const fuels = (await t.soft('RDW', t.ask('RDW', `${URL}8ys7-d773${q}`, { ttl: 36e5 }))) || [],
    make = calm(r.merk || '').trim(),
    // some makers write their name in front of the model once more
    model = (r.handelsbenaming || '').replace(new RegExp(`^${(r.merk || '').replace(/[^\p{L}\d ]/gu, '\\$&')}\\s+`, 'i'), ''),
    first = date(r.datum_eerste_toelating),
    here = date(r.datum_eerste_tenaamstelling_in_nederland),
    until = date(r.vervaldatum_apk),
    colours = [r.eerste_kleur, r.tweede_kleur].map(c => say(COLOUR, c)).filter(Boolean);
  return {
    facts: {
      Vehicle: [make, calm(model)].filter(Boolean).join(' '),
      Colour: colours.map((c, i) => (i ? c.toLowerCase() : c)).join(' and ') || 'Not in the register',
      'Type of vehicle': say(TYPE, r.voertuigsoort),
      Body: say(BODY, r.inrichting),
      'First registered': first && day(first),
      'In the Netherlands since': here && here !== first ? day(here) : '',
      'Inspection (APK)':
        until && (until < new Date().toISOString().slice(0, 10) ? `Ran out on ${day(until)}` : `Valid until ${day(until)}`),
      Engine: [
        r.cilinderinhoud > 0 && `${(r.cilinderinhoud / 1000).toFixed(1)} litres`,
        r.aantal_cilinders > 0 && `${r.aantal_cilinders} cylinders`,
        fuels
          .map(f => FUEL[f.brandstof_omschrijving] || f.brandstof_omschrijving)
          .filter(Boolean)
          .join(' and '),
      ]
        .filter(Boolean)
        .join(', ')
        .replace(/^\p{Ll}/u, c => c.toUpperCase()),
      Seats: r.aantal_zitplaatsen || '',
      Insured: { Ja: 'Yes', Nee: 'No' }[r.wam_verzekerd] || '',
      Exported: r.export_indicator === 'Ja' ? 'Yes, it has left the Dutch register' : '',
      'Open recall': r.openstaande_terugroepactie_indicator === 'Ja' ? 'Yes, a repair by the maker is still to be done' : '',
      'Distance driven':
        r.tellerstandoordeel === 'Onlogisch' ? 'The readings do not fit each other. The counter may have been turned back' : '',
      Country: 'Netherlands',
    },
    items: make ? [{ kind: 'org', label: make, rel: 'made by', c: 3 }] : [],
    note: 'Hold this against the vehicle in the photo. If make, model or colour differ, the plate belongs to another vehicle or was misread. A colour can also have been changed. The register names no owner.',
  };
}
