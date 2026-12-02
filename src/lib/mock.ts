import type { Friend, FriendActivity, LeaderboardEntry, Spot, StudySession } from '@/types';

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
    kind: 'session',
    action: 'finished a session',
    detail: '3.2h @ Biotech Commons · Designing Dormant',
    ago: '4h',
  },
  {
    id: 'a2',
    people: [{ name: 'Sophie Li', avatar: avatars.sophie }, { name: 'Kevin Chen', avatar: avatars.kevin }],
    kind: 'session',
    action: 'finished a session',
    detail: '2.1h @ Blank Street · Developing Dormant',
    ago: '9h',
  },
  {
    id: 'a3',
    people: [{ name: 'Ryan Saito', avatar: avatars.ryan }],
    kind: 'goal',
    action: 'hit their weekly goal',
    detail: '10 hours this week',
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

export const recentSessions: StudySession[] = [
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
