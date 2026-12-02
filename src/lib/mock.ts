import type { Friend, FriendActivity, LeaderboardEntry, Person, Spot, StudySession } from '@/types';

export const spots: Spot[] = [
  {
    id: 'tangen',
    name: 'Tangen Hall',
    shortName: 'Tangen Hall',
    image: require('@/assets/images/tangen.jpg'),
    distanceMi: 0.5,
    studyingCount: 10,
    about: 'A modern entrepreneurship and innovation hub with collaborative workspaces, open seating areas, and reservable group rooms.',
    features: ['wifi', 'outlets', 'open_seating', 'group_rooms'],
    hours: { open: '7:00 AM', close: '10:00 PM' },
    isOpen: true,
    address: '115 S. 40th Street',
  },
  {
    id: 'vanpelt',
    name: 'Van Pelt-Dietrich Library Center',
    shortName: 'Van Pelt Library',
    image: require('@/assets/images/vanpelt.jpg'),
    distanceMi: 0.4,
    studyingCount: 80,
    about: "Penn's main library, with quiet floors, group study rooms, and the Weigle Information Commons.",
    features: ['wifi', 'outlets', 'open_seating', 'group_rooms', 'quiet'],
    hours: { open: '8:00 AM', close: '2:00 AM' },
    isOpen: true,
    address: '3420 Walnut Street',
  },
  {
    id: 'biotech',
    name: 'Biotech Commons',
    shortName: 'Biotech Commons',
    image: require('@/assets/images/biotech.jpg'),
    distanceMi: 0.2,
    studyingCount: 40,
    about: 'A bright study space with long tables and booths, popular with pre-med and science students.',
    features: ['wifi', 'outlets', 'open_seating'],
    hours: { open: '8:00 AM', close: '12:00 AM' },
    isOpen: true,
    address: '3610 Hamilton Walk',
  },
  {
    id: 'fisher',
    name: 'Fisher Fine Arts Library',
    shortName: 'Fisher Fine Arts',
    image: require('@/assets/images/fisher.jpg'),
    distanceMi: 0.4,
    studyingCount: 40,
    about: 'A historic reading room with high ceilings and big windows. Very quiet.',
    features: ['wifi', 'outlets', 'quiet'],
    hours: { open: '9:00 AM', close: '11:00 PM' },
    isOpen: true,
    address: '220 S. 34th Street',
  },
  {
    id: 'gutmann',
    name: 'Amy Gutmann Hall',
    shortName: 'Amy Gutmann Hall',
    image: require('@/assets/images/gutmann.jpg'),
    distanceMi: 0.6,
    studyingCount: 30,
    about: "Penn Engineering's data science building, with open lounges and bookable rooms.",
    features: ['wifi', 'outlets', 'open_seating', 'group_rooms'],
    hours: { open: '7:00 AM', close: '11:00 PM' },
    isOpen: true,
    address: '3317 Chestnut Street',
  },
  {
    id: 'huntsman',
    name: 'Huntsman Hall',
    shortName: 'Huntsman Hall',
    image: require('@/assets/images/huntsman.jpg'),
    distanceMi: 0.1,
    studyingCount: 100,
    about: "Wharton's main building, with group study rooms on every floor and a busy forum.",
    features: ['wifi', 'outlets', 'open_seating', 'group_rooms'],
    hours: { open: '7:00 AM', close: '12:00 AM' },
    isOpen: true,
    address: '3730 Walnut Street',
  },
  {
    id: 'starbucks',
    name: 'Starbucks @ 1920 Commons',
    shortName: 'Starbucks @ 1920',
    image: require('@/assets/images/starbucks.jpg'),
    distanceMi: 0.2,
    studyingCount: 50,
    about: 'Coffee and casual seating. Good for light work, but it gets loud.',
    features: ['wifi', 'open_seating'],
    hours: { open: '7:00 AM', close: '9:00 PM' },
    isOpen: false, // closed, so the "Open now" filter has something to hide
    address: '3800 Locust Walk',
  },
];

const avatars = {
  kevin: require('@/assets/images/kevin.png'),
  carol: require('@/assets/images/carol.png'),
  sophie: require('@/assets/images/sophie.png'),
  ryan: require('@/assets/images/ryan.png'),
};

// Everyone signed up, as seen by you (for search, requests and your friends list).
// The API changes `status` when you add, accept or decline.
const nobody = require('@/assets/images/profile.png'); // default picture for people without one
export const people: Person[] = [
  { id: 'kevin', name: 'Kevin Chen', email: 'kchen@seas.upenn.edu', avatar: avatars.kevin, status: 'friends' },
  { id: 'carol', name: 'Carol Li', email: 'carolli@sas.upenn.edu', avatar: avatars.carol, status: 'friends' },
  { id: 'sophie', name: 'Sophie Li', email: 'sophieli@seas.upenn.edu', avatar: avatars.sophie, status: 'friends' },
  { id: 'ryan', name: 'Ryan Saito', email: 'rsaito@wharton.upenn.edu', avatar: avatars.ryan, status: 'friends' },
  { id: 'maya', name: 'Maya Patel', email: 'mpatel@seas.upenn.edu', avatar: nobody, status: 'received' },
  { id: 'jordan', name: 'Jordan Lee', email: 'jlee@wharton.upenn.edu', avatar: nobody, status: 'received' },
  { id: 'ethan', name: 'Ethan Wu', email: 'ethanwu@sas.upenn.edu', avatar: nobody, status: 'sent' },
  { id: 'priya', name: 'Priya Shah', email: 'pshah@nursing.upenn.edu', avatar: nobody, status: 'none' },
  { id: 'daniel', name: 'Daniel Kim', email: 'dkim@seas.upenn.edu', avatar: nobody, status: 'none' },
  { id: 'lucia', name: 'Lucia Gomez', email: 'lgomez@sas.upenn.edu', avatar: nobody, status: 'none' },
];

export const friends: Friend[] = [
  { id: 'kevin', name: 'Kevin Chen', avatar: avatars.kevin, studyingAt: 'Huntsman Hall', studyingForMin: 74 },
  { id: 'carol', name: 'Carol Li', avatar: avatars.carol, studyingAt: 'Van Pelt-Dietrich Library Center', studyingForMin: 38 },
  { id: 'sophie', name: 'Sophie Li', avatar: avatars.sophie, studyingAt: '3 Green Open Lounge @ Hill', studyingForMin: 157 },
  { id: 'ryan', name: 'Ryan Saito', avatar: avatars.ryan, studyingAt: 'Dorm', studyingForMin: 87 },
];

export const friendActivity: FriendActivity[] = [
  {
    id: 'a1',
    people: [{ name: 'Ryan Saito', avatar: avatars.ryan }, { name: 'Carol Li', avatar: avatars.carol }],
    action: 'finished a session',
    detail: '3.2h @ Biotech Commons · Designing Dormant',
    ago: '4h',
  },
  {
    id: 'a2',
    people: [{ name: 'Sophie Li', avatar: avatars.sophie }, { name: 'Kevin Chen', avatar: avatars.kevin }],
    action: 'finished a session',
    detail: '2.1h @ Blank Street · Developing Dormant',
    ago: '9h',
  },
  {
    id: 'a3',
    people: [{ name: 'Ryan Saito', avatar: avatars.ryan }],
    action: 'finished a session',
    detail: '1.4h @ Huntsman Hall · Finance problem set',
    ago: '16h',
  },
];

// makes a date `daysAgo` days back at hour:minute, e.g. at(0, 19, 15) = today 7:15 PM
function at(daysAgo: number, hour: number, minute: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// All your finished sessions, newest first: two recent ones, then November's (made from the calendar below)
const latest: StudySession[] = [
  {
    id: 's1',
    spot: { id: 'tangen', name: 'Tangen Hall', image: spots[0].image },
    project: 'Dormant',
    projectTag: 'Spark Work',
    notes: 'Created whole log in steps and finished all basic screens for the taskbar. Next steps: want to make sure color scheme is consistent and work more on the design (esp. friends)',
    startedAt: at(0, 19, 15),
    endedAt: at(0, 23, 21),
    pausedSeconds: 0,
    pausedAt: null,
  },
  {
    id: 's2',
    spot: { id: 'vanpelt', name: 'Van Pelt-Dietrich Library Center', image: spots[1].image },
    startedAt: at(1, 14, 0),
    endedAt: at(1, 15, 6),
    pausedSeconds: 0,
    pausedAt: null,
  },
];
// Your hours each day this week, Monday first. Days that haven't happened yet are 0,
// so on a Tuesday only Monday and Tuesday have hours.
export function myWeekBars() {
  const pattern = [2.6, 1.5, 3.6, 2.4, 0.9, 1.1, 4.0];
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, i) => ({ label, hours: i <= today ? pattern[i] : 0 }));
}

export function myWeekHours() {
  return Math.round(myWeekBars().reduce((sum, b) => sum + b.hours, 0) * 10) / 10;
}

// This week's hours (Monday to Sunday), you and your friends. The API sorts it.
export function leaderboard(): LeaderboardEntry[] {
  return [
    { id: 'kevin', name: 'Kevin', avatar: avatars.kevin, hours: 3.5, isYou: false },
    { id: 'me', name: 'You', avatar: avatars.sophie, hours: myWeekHours(), isYou: true },
    { id: 'carol', name: 'Carol', avatar: avatars.carol, hours: 2, isYou: false },
    { id: 'ryan', name: 'Ryan', avatar: avatars.ryan, hours: 5, isYou: false },
  ];
}

// November 2026 (the fake "Month" view): hours each day, and where you studied most that day
export const monthDays = [3, 1.5, 1.5, 3, 1.5, 0, 1.5, 3, 4.5, 1, 3, 0, 1.5, 1, 1.5, 3, 4.5, 0, 1.5, 1.5, 1.5, 3, 1.5, 3, 1.5, 3, 4.5, 0, 4.5, 1.5];
const monthSpotIds = ['tangen', 'vanpelt', 'vanpelt', 'tangen', 'huntsman', 'fisher'];
const shortNames: Record<string, string> = { tangen: 'Tangen', vanpelt: 'Van Pelt', huntsman: 'Huntsman', fisher: 'Fisher' };
export const monthDaySpots = monthDays.map((h, i) => (h === 0 ? null : shortNames[monthSpotIds[i % 6]]));

// One session per November day with hours, starting at 2 PM, so tapping a day has something to show
const november: StudySession[] = monthDays.flatMap((hours, i) => {
  if (hours === 0) return [];
  const spot = spots.find((x) => x.id === monthSpotIds[i % 6])!;
  const start = new Date(2026, 10, i + 1, 14, 0);
  return [
    {
      id: `nov-${i + 1}`,
      spot: { id: spot.id, name: spot.name, image: spot.image },
      startedAt: start.toISOString(),
      endedAt: new Date(start.getTime() + hours * 3_600_000).toISOString(),
      pausedSeconds: 0,
      pausedAt: null,
    },
  ];
});

export const sessions: StudySession[] = [...latest, ...november].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
