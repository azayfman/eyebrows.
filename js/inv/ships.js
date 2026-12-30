// What a ship's number says by itself: the check digit of an IMO number, and the country in an MMSI number.
import { regionName } from '../core/dom.js';
/* The first three digits of an MMSI number stand for a country (table of the International Telecommunication Union). */
const CODES =
  'AL201 AD202 AT203 PT204 BE205 BY206 BG207 VA208 CY209,210,212 DE211,218 GE213 MD214 MT215,229,248,249,256 AM216 DK219,220 ES224,225 FR226,227,228 FI230 FO231 GB232,233,234,235 GI236 GR237,239,240,241 HR238 MA242 HU243 NL244,245,246 IT247 IE250 IS251 LI252 LU253 MC254 PT255,263 NO257,258,259 PL261 ME262 RO264 SE265,266 SK267 SM268 CH269 CZ270 TR271 UA272 RU273 MK274 LV275 EE276 LT277 SI278 RS279 ' +
  'AI301 US303,338,366,367,368,369 AG304,305 CW306 AW307 BS308,309,311 BM310 BZ312 BB314 CA316 KY319 CR321 CU323 DM325 DO327 GP329 GD330 GL331 GT332 HN334 HT336 JM339 KN341 LC343 MX345 MQ347 MS348 NI350 PA351,352,353,354,355,356,357,370,371,372,373,374 PR358 SV359 PM361 TT362 TC364 VC375,376,377 VG378 VI379 ' +
  'AF401 SA403 BD405 BH408 BT410 CN412,413,414 TW416 LK417 IN419 IR422 AZ423 IQ425 IL428 JP431,432 TM434 KZ436 UZ437 JO438 KR440,441 PS443 KP445 KW447 LB450 KG451 MO453 MV455 MN457 NP459 OM461 PK463 QA466 SY468 AE470,471 TJ472 YE473,475 HK477 BA478 ' +
  'TF501,607,618,635 AU503 MM506 BN508 FM510 PW511 NZ512 KH514,515 CX516 CK518 FJ520 CC523 ID525 KI529 LA531 MY533 MP536 MH538 NC540 NU542 NR544 PF546 PH548 TL550 PG553 PN555 SB557 AS559 WS561 SG563,564,565,566 TH567 TO570 TV572 VN574 VU576,577 WF578 ' +
  'ZA601 AO603 DZ605 SH608,665 BI609 BJ610 BW611 CF612 CM613 CG615 KM616,620 CV617 CI619 DJ621 EG622 ET624 ER625 GA626 GH627 GM629 GW630 GQ631 GN632 BF633 KE634 LR636,637 SS638 LY642 LS644 MU645 MG647 ML649 MZ650 MR654 MW655 NE656 NG657 NA659 RE660 RW661 SD662 SN663 SC664 SO666 SL667 ST668 SZ669 TD670 TG671 TN672 TZ674,677 UG675 CD676 ZM678 ZW679 ' +
  'AR701 BR710 BO720 CL725 CO730 EC735 FK740 GF745 GY750 PY755 PE760 SR765 UY770 VE775';
const LAND = new Map(
  CODES.split(' ').flatMap(x =>
    x
      .slice(2)
      .split(',')
      .map(n => [n, x.slice(0, 2)]),
  ),
);
/** The two-letter country behind three MMSI digits, or ''. */
export const mmsiCountry = digits => LAND.get(String(digits)) || '';
const land = d => {
  const c = mmsiCountry(d);
  return c ? regionName(c) : '';
};
/* Not every MMSI number belongs to a ship: [start of the number, what has it, whether a country follows] */
const OTHER = [
  [/^111(\d{3})/, 'a rescue aircraft', 1],
  [/^970/, 'a rescue beacon (search and rescue transmitter)'],
  [/^972/, 'a man-overboard beacon'],
  [/^974/, 'an emergency beacon that a ship lets go when it sinks'],
  [/^98(\d{3})/, 'a small craft that belongs to a larger ship', 1],
  [/^99(\d{3})/, 'a buoy, lighthouse or other sea mark', 1],
  [/^00(\d{3})/, 'a coast station', 1],
  [/^0(\d{3})/, 'a group of ships', 1],
  [/^8(\d{3})/, 'a hand-held radio', 1],
];
export const imoValid = d => /^\d{7}$/.test(d) && [...d.slice(0, 6)].reduce((s, x, i) => s + x * (7 - i), 0) % 10 === +d[6];
/** One sentence about an IMO or MMSI number as typed, or '' for no digits. */
export function aboutNumber(text) {
  const d = String(text).replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 7)
    return imoValid(d)
      ? 'This can be a real IMO number: its check digit fits. That does not show that a ship has it.'
      : 'Not a valid IMO number: the check digit does not fit.';
  if (d.length !== 9) return 'IMO numbers have 7 digits, MMSI numbers have 9.';
  for (const [re, what, where] of OTHER) {
    const m = re.exec(d);
    if (m) return `An MMSI number like this is for ${what}${where && land(m[1]) ? ` (${land(m[1])})` : ''}.`;
  }
  const c = land(d.slice(0, 3));
  return c
    ? `An MMSI number of a ship registered in ${c}. Some ships send a false one.`
    : 'No country uses numbers that start like this, so it is probably false or mistyped.';
}
