// What the camera data of a photo says about its time and place, in words: the camera's clock beside that of the satellites, how exact the
// position is, and where the camera pointed.
import { plural } from '../core/dom.js';
import { height } from '../core/units.js';
import { declination } from './magnetic.js';

/** A time as the file writes it: { t: the clock time, as if that clock showed world time, z: minutes ahead of world time, or null }. */
export function wall(v) {
  const m = /^\s*(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?(?:\.\d+)?\s*(Z|[+-]\d\d:?\d\d)?/.exec(v ?? '');
  if (!m || m[1] === '0000') return null;
  return { t: Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6] || 0), z: zone(m[7]) };
}
const zone = s => {
  const m = /^([+-])(\d\d):?(\d\d)/.exec(s ?? '');
  return m ? (m[1] === '-' ? -1 : 1) * (m[2] * 60 + +m[3]) : s === 'Z' ? 0 : null;
};
export const ahead = z =>
  `UTC${z < 0 ? '−' : '+'}${Math.floor(Math.abs(z) / 60)}${z % 60 ? ':' + String(Math.abs(z) % 60).padStart(2, '0') : ''}`;
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
export const saidTime = t => DATE.format(t);
/** Where the camera pointed, in degrees, or null. */
export const pointed = ex => {
    const v = ex?.GPSImgDirection;
    return v != null && v !== '' && Number.isFinite(+v) ? +v : null;
  },
  magnetic = ex => /^m/i.test(ex?.GPSImgDirectionRef || '');
/** The same in words. A compass points to magnetic north, which can be many degrees away from true north. at: when, in ms. */
export function pointedWords(ex, at) {
  const v = pointed(ex);
  if (v === null) return '';
  if (/^t/i.test(ex.GPSImgDirectionRef || '')) return `${v.toFixed(0)}° from true north`;
  if (!magnetic(ex)) return `${v.toFixed(0)}°`;
  const off = ex.latitude != null ? declination(ex.latitude, ex.longitude, at) : null;
  return `${v.toFixed(0)}° from magnetic north${off === null ? '' : `, about ${((v + off + 360) % 360).toFixed(0)}° from true north there`}`;
}
/** The place, its height and how exact it is, as the file says. */
export function placeWords(ex) {
  if (ex.latitude == null) return '';
  const up = Number(ex.GPSAltitude),
    below = /^(1|below)/i.test(String(ex.GPSAltitudeRef)), // a word, a number or a row of one byte
    near = Number(ex.GPSHPositioningError);
  return [
    `${ex.latitude.toFixed(6)}, ${ex.longitude.toFixed(6)}`,
    ex.GPSAltitude != null && Number.isFinite(up) && `${height(Math.abs(up))} ${below || up < 0 ? 'below' : 'above'} sea level`,
    near > 0 && `good to about ${height(Math.max(1, near))}`,
  ]
    .filter(Boolean)
    .join(', ');
}
// clocks that are not whole hours from world time, such as those of India, Nepal and Newfoundland
const PARTLY = [-570, -210, -150, 210, 270, 330, 345, 390, 525, 570, 630, 765, 825],
  NEAR = 6e5;
/** The time zone that explains a difference to world time, in minutes, or null. */
function zoneOf(ms) {
  const whole = Math.round(ms / 36e5) * 60,
    z = [whole, ...PARTLY].sort((a, b) => Math.abs(ms - a * 6e4) - Math.abs(ms - b * 6e4))[0];
  return z >= -720 && z <= 840 && Math.abs(ms - z * 6e4) <= NEAR ? z : null;
}
/** The satellites' own time in a photo: { t: in ms, day: whether the day is given too }, or null. No wrong setting can shift it. */
export function satTime(ex) {
  const s = ex?.GPSTimeStamp,
    [hour, min, sec = 0] = Array.isArray(s)
      ? s.map(Number)
      : (/^(\d+):(\d+)(?::(\d+))?/.exec(s ?? '') || []).slice(1).map(v => +(v || 0)),
    day = wall(`${ex?.GPSDateStamp} 00:00:00`);
  if (!(hour < 24 && min < 60)) return null;
  return { t: (day?.t ?? 0) + (hour * 60 + min) * 6e4 + Math.floor(sec) * 1e3, day: !!day };
}
/** What lies between two clocks, in words. */
function apart(ms) {
  const m = Math.round(Math.abs(ms) / 6e4);
  if (m < 120) return plural(m, 'minute');
  if (m < 2880) return `${plural(Math.floor(m / 60), 'hour')}${m % 60 ? ` ${plural(m % 60, 'minute')}` : ''}`;
  return plural(Math.round(m / 1440), 'day');
}
/**
 * The satellite time beside the camera's clock: { said, warn }. shot: from shotTime(). A phone writes the time of the last position,
 * which can be some minutes old.
 */
export function clocks(ex, shot) {
  const sat = satTime(ex);
  if (!sat) return {};
  const said = sat.day ? `${saidTime(sat.t)} UTC` : `${new Date(sat.t).toISOString().slice(11, 16)} UTC`;
  if (!shot || (shot.z === null && !sat.day)) return { said };
  let off = shot.t - (shot.z ?? 0) * 6e4 - sat.t;
  if (!sat.day) off = ((((off + 432e5) % 864e5) + 864e5) % 864e5) - 432e5;
  if (Math.abs(off) <= NEAR)
    return { said: `${said}, fits the camera’s clock${Math.abs(off) > 15e4 ? ` to ${apart(off)}` : ''}` };
  return {
    said: `${said}, does not fit the camera’s clock`,
    warn: `The satellite time and the camera’s clock are ${apart(off)} apart${shot.z === null ? ', which no time zone explains' : ''}. The satellite time comes from outside, so a camera set to a wrong time cannot shift it. Either the camera’s clock was wrong, or one of the two was changed later, or the camera kept an old position.`,
  };
}
/** A weak sign: the camera's clock belongs to a part of the world far from the place. */
export function farZone(ex, shot) {
  if (shot?.z == null || ex?.longitude == null || (ex.latitude === 0 && ex.longitude === 0)) return '';
  const usual = Math.round(ex.longitude / 15) * 60,
    off = ((((shot.z - usual + 720) % 1440) + 1440) % 1440) - 720;
  // no country's clock is more than four hours from its Sun
  return Math.abs(off) > 270
    ? `The camera’s clock was set to ${ahead(shot.z)}, but at this position clocks show about ${ahead(usual)}. A camera still set to the time at home does this, and so does a position that was added or changed later.`
    : '';
}
/** When a photo was taken: { t, z, sure, at }, or null. sure: how the zone is known. at: for a link to Geoint. */
export function shotTime(ex) {
  const w = wall(ex?.DateTimeOriginal);
  if (!w) return null;
  let z = zone(ex.OffsetTimeOriginal ?? ex.OffsetTime) ?? w.z,
    sure = z === null ? '' : 'by the camera';
  const sat = z === null && satTime(ex);
  if (sat?.day) {
    // the satellites give world time, which tells how far ahead the camera's clock was
    const off = zoneOf(w.t - sat.t);
    if (off !== null) {
      z = off;
      sure = 'by the satellite clock';
    }
  }
  return { t: w.t, z, sure, at: z === null ? new Date(w.t).toISOString().slice(0, 19) : w.t - z * 6e4 };
}
export const shotAt = s =>
  s && `${saidTime(s.t)} on the camera’s own clock${s.z === null ? ', time zone not given' : `, ${ahead(s.z)} ${s.sure}`}`;
/** Maker and model. Many cameras write their maker into both. */
export function cameraWords(ex) {
  const make = String(ex?.Make || '').trim(),
    model = String(ex?.Model || '').trim(),
    [first] = make.toLowerCase().split(' ');
  return first && model.toLowerCase().startsWith(first) ? model : `${make} ${model}`.trim();
}
