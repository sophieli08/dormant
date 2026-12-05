// Badges, like GitHub's profile achievements. The database works out who has which
// (badges_for in supabase/migrations/20261205000073_badges.sql); this file says what each one is
// called, what it looks like and how you earn it.
//
// tiers: the thresholds for x1, x2, x3... Keep them the same as the `defs` list in that migration.
// Only sessions with 15+ minutes studied count, and places count public spots only.

export type BadgeKey =
  | 'hill_explorer'
  | 'library_tour'
  | 'rooftops'
  | 'explorer'
  | 'streak'
  | 'bookworm'
  | 'marathon'
  | 'night_owl'
  | 'early_bird'
  | 'weekend'
  | 'study_buddy'
  | 'showed_up'
  | 'filmmaker';

export type BadgeDef = {
  key: BadgeKey;
  name: string;
  emoji: string;
  tint: [light: string, dark: string]; // the medal's color
  tiers: number[];
  goal: (n: number) => string; // how to earn the tier that needs n: "Study at 3 different Hill spots"
  count: (n: number) => string; // n of what it counts: "3 Hill spots", "4h"
};

/** One badge for one person, from the database. */
export type Badge = {
  key: BadgeKey;
  tier: number; // 0 = not earned yet
  progress: number; // spots, sessions, days or hours, depending on the badge
  nextAt: number | null; // the next threshold (null once every tier is earned)
  earnedOn: string | null; // 'YYYY-MM-DD' (Philadelphia day)
  tierOn: string | null; // the day they reached the tier they're on
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function hours(n: number) {
  const whole = Math.floor(n);
  const min = Math.round((n - whole) * 60);
  if (min === 60) return `${whole + 1}h`;
  return min && whole < 10 ? `${whole}h ${min}m` : `${whole}h`;
}

export const BADGES: BadgeDef[] = [
  {
    key: 'hill_explorer',
    name: 'Hill explorer',
    emoji: '⛰️',
    tint: ['#E9DCC4', '#4A3F2C'],
    tiers: [3, 5],
    goal: (n) => `Study at ${n} different Hill spots`,
    count: (n) => plural(n, 'Hill spot'),
  },
  {
    key: 'library_tour',
    name: 'Library tour',
    emoji: '📚',
    tint: ['#D9E4F0', '#2C3B4C'],
    tiers: [2],
    goal: () => 'Study at Van Pelt and Fisher Fine Arts',
    count: (n) => plural(n, 'library', 'libraries'),
  },
  {
    key: 'rooftops',
    name: 'Rooftops',
    emoji: '🌇',
    tint: ['#F3DCCB', '#4D3428'],
    tiers: [1, 3],
    goal: (n) => (n === 1 ? 'Study on a high rise rooftop' : `Study on all ${n} high rise rooftops`),
    count: (n) => plural(n, 'rooftop'),
  },
  {
    key: 'explorer',
    name: 'Campus explorer',
    emoji: '🧭',
    tint: ['#D5E6D0', '#2B4232'],
    tiers: [5, 10, 20],
    goal: (n) => `Study at ${n} different spots`,
    count: (n) => plural(n, 'spot'),
  },
  {
    key: 'streak',
    name: 'On a roll',
    emoji: '🔥',
    tint: ['#F6D9CF', '#4E2C25'],
    tiers: [7, 30, 100],
    goal: (n) => `Study ${n} days in a row`,
    count: (n) => plural(n, 'day'),
  },
  {
    key: 'bookworm',
    name: 'Bookworm',
    emoji: '🐛',
    tint: ['#E2EBC9', '#3A4426'],
    tiers: [10, 50, 100, 250],
    goal: (n) => `Study ${n} hours in all`,
    count: hours,
  },
  {
    key: 'marathon',
    name: 'Marathon',
    emoji: '🏃',
    tint: ['#DCD8F0', '#36324D'],
    tiers: [4, 6, 8],
    goal: (n) => `Study ${n} hours in one session`,
    count: hours,
  },
  {
    key: 'night_owl',
    name: 'Night owl',
    emoji: '🦉',
    tint: ['#D3D7E8', '#2A2F45'],
    tiers: [1, 10, 25],
    goal: (n) => (n === 1 ? 'Study past midnight' : `Study past midnight ${n} times`),
    count: (n) => plural(n, 'late night'),
  },
  {
    key: 'early_bird',
    name: 'Early bird',
    emoji: '🐤',
    tint: ['#F5EBC4', '#4A4224'],
    tiers: [1, 10, 25],
    goal: (n) => (n === 1 ? 'Lock in before 7am' : `Lock in before 7am ${n} times`),
    count: (n) => plural(n, 'early start'),
  },
  {
    key: 'weekend',
    name: 'Weekend warrior',
    emoji: '⚔️',
    tint: ['#E6D6E8', '#43304A'],
    tiers: [1, 5, 10],
    goal: (n) => (n === 1 ? 'Study on a Saturday and the Sunday after' : `Study both days of ${n} weekends`),
    count: (n) => plural(n, 'weekend'),
  },
  {
    key: 'study_buddy',
    name: 'Study buddy',
    emoji: '🤝',
    tint: ['#F2DDD2', '#4A3329'],
    tiers: [1, 10, 25],
    goal: (n) => (n === 1 ? 'Study with a friend' : `Study with friends ${n} times`),
    count: (n) => plural(n, 'session'),
  },
  {
    key: 'showed_up',
    name: 'Showed up',
    emoji: '📍',
    tint: ['#F3D6D6', '#4C2B2E'],
    tiers: [1, 5, 20],
    goal: (n) => (n === 1 ? 'Study at a plan you’re going to' : `Study at ${n} plans you’re going to`),
    count: (n) => plural(n, 'plan'),
  },
  {
    key: 'filmmaker',
    name: 'Filmmaker',
    emoji: '🎬',
    tint: ['#DDE3E6', '#2F383C'],
    tiers: [1, 10, 25],
    goal: (n) => (n === 1 ? 'Record a timelapse' : `Record ${n} timelapses`),
    count: (n) => plural(n, 'timelapse'),
  },
];

export const badgeDef = (key: BadgeKey) => BADGES.find((b) => b.key === key);

/** "2 of 3 Hill spots", "1h 53m of 4h" */
export function progressLabel(def: BadgeDef, badge: Badge) {
  if (badge.nextAt == null) return def.count(badge.progress);
  const have = def.count === hours ? hours(badge.progress) : String(Math.floor(badge.progress));
  return `${have} of ${def.count(badge.nextAt)}`;
}

/** 'YYYY-MM-DD' → "Dec 4, 2026" (the day as stored, no time zone shift) */
export function badgeDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
