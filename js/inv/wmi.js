// What the first three characters of a vehicle number say, without asking anybody: the country that gave the code out, and the
// maker. Countries by ISO 3780 as of April 2025; makers: the common ones, among them those that the American register lacks.
const ORDER = 'ABCDEFGHJKLMNPRSTUVWXYZ1234567890',
  // one letter or digit, or from – to for the second character
  LANDS = `AA-AH ZA,BA-BB AO,BF-BG KE,CA-CB EG,CF-CG MA,AX-AY TN,BL NG,BR DZ,H CN,J JP,KF-KH IL,KL-KR KR,K1-K3 KR,KS-KT JO,L CN,
MA-ME IN,MY-M0 IN,P5-P0 IN,MF-MK ID,ML-MR TH,MS MM,MX KZ,NA-NE IR,N1-N5 IR,NF-NG PK,NL-NR TR,N7-N8 TR,NS-NT UZ,NV AZ,PA-PC PH,
PF-PG SG,PL-PR MY,PS-PT BD,RA-RB AE,RF-RK TW,RL-RN VN,RS-RT SA,E RU,SA-SM GB,SN-ST DE,SU-SZ PL,S1-S2 LV,S3 GE,TA-TH CH,
TJ-TP CZ,TR-TV HU,TW-T2 PT,T3-T5 RS,T7-T8 NL,UA-UC ES,UH-UM DK,UN-UR IE,UU-UX RO,U1-U2 MK,U5-U7 SK,U8-U0 BA,VA-VE AT,VF-VR FR,
VX-V2 FR,VS-VW ES,V3-V5 HR,V6-V8 EE,W DE,XA-XC BG,XF-XH GR,XL-XR NL,XD-XE RU,XJ-XK RU,XS-XW RU,XZ-X0 RU,XX-XY LU,YA-YE BE,
YF-YK FI,YS-YW SE,YX-Y2 NO,Y3-Y5 BY,Y6-Y9 UA,ZA-ZU IT,ZX-ZZ SI,Z3-Z5 LT,Z6-Z0 RU,1 US,4 US,5 US,7 US,2 CA,3A-3X MX,6Y-61 NZ,6 AU,
8A-8E AR,8F-8G CL,8L-8N EC,8S-8W PE,8X-8Z VE,9A-9E BR,91-90 BR,9F-9G CO,9S-9V UY`
    .split(',')
    .map(s => s.trim().split(' ')),
  MAKERS = `Audi: WAU WUA WA1 TRU|Alfa Romeo: ZAR|Alpine: VFA|Aston Martin: SCF|Bentley: SCB|BMW: WBA WBS WBY WBX WB1|BYD: LGX|
Citroën: VF7 VR7|Dacia: UU1|DS: VR1|FAW-Volkswagen: LFV|Ferrari: ZFF|Fiat: ZFA SUF|Ford: WF0 NM0 X9F LVS|GAZ: X96|
Honda: JHM SHH SHS|Hyundai: KMH TMA NLH|Iveco: ZCF WJM|JAC: LJ1|Jaguar: SAJ|KAMAZ: XTC|Kia: KNA KNC KND KNE U5Y U6Y|Lada: XTA|
Lamborghini: ZHW|Lancia: ZLA|Land Rover: SAL|Lotus: SCC|MAN: WMA|Maserati: ZAM|Mazda: JMZ JM1 JM3|
Mercedes-Benz: WDB WDD WDC WDF W1K W1N W1V|Mini: WMW|Mitsubishi: JMB|Nissan: JN1 SJN VSK|Opel or Vauxhall: W0L W0V VSX|
Peugeot: VF3 VR3|Porsche: WP0 WP1|Renault: VF1 X7L|Rolls-Royce: SCA|Saab: YS3 YK1|SAIC General Motors: LSG|SAIC Volkswagen: LSV|
Scania: YS2|SEAT or Cupra: VSS|Škoda: TMB|Smart: WME|SsangYong: KPT|Subaru: JF1 JF2|Suzuki: TSM MA3 JSA|Tata: MAT|
Tesla: 5YJ 7SA LRW XP7|Toyota: SB1 VNK NMT JTD JTE JTM JTN|UAZ: XTT|Volkswagen: WVW WVG WV1 WV2 WV3 XW8|Volvo: YV1 YV4|
Volvo Trucks: YV2`
    .split('|')
    .flatMap(s => {
      const [name, codes] = s.trim().split(': ');
      return codes.split(' ').map(c => [c, name]);
    });
/** { land: country code or '', maker: name or '' } of a vehicle number. */
export function byCode(vin) {
  const [a, b] = vin,
    at = c => ORDER.indexOf(c),
    land = LANDS.find(([r]) => {
      const [from, to = from] = r.split('-');
      return from[0] === a && (from.length === 1 || (at(b) >= at(from[1]) && at(b) <= at(to[1])));
    });
  return { land: land?.[1] || '', maker: MAKERS.find(m => m[0] === vin.slice(0, 3))?.[1] || '' };
}
