// The weather at a place at a moment, from Open-Meteo: a weather model fed with what was measured, hour by hour since 1940.
import { get } from '../core/net.js';
import { compass } from '../core/geo.js';
import * as U from '../core/units.js';

const HOUR = 36e5,
  DAY = 864e5,
  date = t => new Date(t).toISOString().slice(0, 10),
  /** What falls, by the WMO's numbers for the weather. */
  falls = c =>
    c >= 95
      ? 'thunderstorm'
      : c === 56 || c === 57 || c === 66 || c === 67
        ? 'freezing rain'
        : (c >= 71 && c <= 77) || c === 85 || c === 86
          ? 'snow'
          : c >= 80
            ? 'showers'
            : c >= 61
              ? 'rain'
              : c >= 51
                ? 'drizzle'
                : 'rain',
  sky = (c, clouds) =>
    c === 45 || c === 48
      ? 'fog'
      : clouds < 10
        ? 'clear sky'
        : clouds < 35
          ? 'mostly clear'
          : clouds < 65
            ? 'partly cloudy'
            : clouds < 90
              ? 'mostly cloudy'
              : 'overcast';
/** From when to when there is any: days further ahead are only a guess. */
export const weatherKnown = t => t >= Date.UTC(1940, 0, 2) && t <= Date.now() + 7 * DAY;
/**
 * In words: "overcast, 14 °C, rain since 09:00, wind 12 km/h from the south-west". clock(ms): writes a time of day. Gives null where
 * the source has nothing, and throws when it does not answer. It is asked about the day and the one before, for a square of 1 km.
 */
export async function weatherAt(lat, lon, t, clock, signal) {
  const old = Date.now() - t > 30 * DAY,
    j = await get(
      `https://${old ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast'}?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
        `&start_date=${date(t - DAY)}&end_date=${date(t + HOUR)}&hourly=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=UTC`,
      { src: 'Open-Meteo', ttl: old ? 30 * DAY : HOUR, signal },
    ),
    w = j?.hourly,
    from = Date.parse(w?.time?.[0] + 'Z'),
    i = Math.round((t - from) / HOUR), // the hour that is closest
    wet = k => w.precipitation[k] >= 0.1;
  if (isNaN(from) || w.temperature_2m?.[i] == null) return null;
  // what fell is counted for the hour that ends at each time
  let k = Math.ceil((t - from) / HOUR),
    rain = '';
  const last = k;
  if (wet(k)) {
    while (k > 0 && wet(k - 1)) k--;
    const codes = w.weather_code.slice(k, last + 1),
      kind = falls(Math.max(...codes.filter(c => c >= 51), 0)),
      since = from + (k - 1) * HOUR;
    rain = `${kind} ${k <= 1 ? 'since the day before' : `since ${clock(since)}`}`;
  } else {
    while (k > 0 && last - k < 7 && !wet(k)) k--;
    if (wet(k)) rain = `${falls(w.weather_code[k])} until ${clock(from + k * HOUR)}, so the ground may still be wet`;
  }
  const wind = w.wind_speed_10m?.[i];
  return [
    sky(w.weather_code[i], w.cloud_cover[i]),
    U.temp(w.temperature_2m[i]),
    wind == null ? '' : wind < 2 ? 'no wind' : `wind ${U.speed(wind)} from the ${compass(w.wind_direction_10m[i])}`,
    rain || 'dry',
  ]
    .filter(Boolean)
    .join(', ');
}
