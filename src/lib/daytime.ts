// "Good morning / afternoon / evening / night", following the real sun where the phone is.
// Sunrise and sunset are worked out from the date (the standard "sunrise equation"),
// so it needs no internet or location permission.

// Where to calculate the sun for: Penn's latitude, and a longitude from the phone's time zone
// (each hour of time zone ≈ 15°). In Philadelphia that's −75°, right on campus; for a student home
// in California it's −120°, so "morning" follows their sunrise, not Philadelphia's.
function sunPlace(date: Date) {
  const year = date.getFullYear();
  // the time zone's standard offset (without daylight saving): the larger of January's and July's
  const standardOffsetMin = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  return { latitude: 39.9522, longitude: -standardOffsetMin / 4 };
}
const rad = Math.PI / 180;
const DAY_MS = 86_400_000;

// Julian day number <-> JavaScript time
const toJulian = (ms: number) => ms / DAY_MS + 2440587.5;
const fromJulian = (j: number) => new Date((j - 2440587.5) * DAY_MS);

// Sunrise and sunset on `date`'s day (accurate to a minute or two)
export function sunTimes(date: Date, place = sunPlace(date)): { sunrise: Date; sunset: Date } {
  const noon = new Date(date);
  noon.setHours(12, 0, 0, 0); // that day's noon, so the result is for the right day
  // longitude is negative west of Greenwich (Philadelphia: −75°)
  const n = Math.round(toJulian(noon.getTime()) - 2451545.0009 + place.longitude / 360);
  const meanNoon = n + 0.0009 - place.longitude / 360; // the day's solar noon, in days since Jan 1, 2000
  const M = (357.5291 + 0.98560028 * meanNoon) % 360; // the sun's position along Earth's orbit
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit = 2451545.0 + meanNoon + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * lambda * rad); // solar noon
  const declination = Math.asin(Math.sin(lambda * rad) * Math.sin(23.4397 * rad));
  const cosHour =
    (Math.sin(-0.833 * rad) - Math.sin(place.latitude * rad) * Math.sin(declination)) /
    (Math.cos(place.latitude * rad) * Math.cos(declination));
  const halfDay = Math.acos(Math.min(1, Math.max(-1, cosHour))) / rad / 360; // half the daylight, in days
  return { sunrise: fromJulian(transit - halfDay), sunset: fromJulian(transit + halfDay) };
}

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

// Minutes since midnight, in the phone's time zone
const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

//   morning:   an hour before sunrise (never before 4 AM) → noon
//   afternoon: noon → sunset, but no later than 6 PM (summer sunsets are ~8:30)
//   evening:   → 2 hours after sunset, kept between 9 and 11 PM
//   night:     → the next morning
export function dayPart(now = new Date()): DayPart {
  const { sunrise, sunset } = sunTimes(now);
  const t = minutesOf(now);
  const morning = Math.max(4 * 60, minutesOf(sunrise) - 60);
  const evening = Math.min(minutesOf(sunset), 18 * 60);
  const night = clamp(minutesOf(sunset) + 120, 21 * 60, 23 * 60);
  if (t >= night || t < morning) return 'night';
  if (t < 12 * 60) return 'morning';
  if (t < evening) return 'afternoon';
  return 'evening';
}

export function greeting(now = new Date()) {
  return `Good ${dayPart(now)}`;
}
