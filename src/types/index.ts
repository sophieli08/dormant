import type { ImageSourcePropType } from 'react-native';

export type Feature = 'wifi' | 'outlets' | 'open_seating' | 'group_rooms';

export type Spot = {
  id: string;
  name: string;                 // full name: "Van Pelt-Dietrich Library Center"
  shortName: string;            // on Home cards: "Van Pelt Library"
  image: ImageSourcePropType;   // fake: require('...')   real: { uri: 'https://...' }
  distanceMi: number;           // 0.4
  studyingCount: number;        // 80 → shown as "80+ studying"
  about: string;
  features: Feature[];
  hours: { open: string; close: string };
  isOpen: boolean;
  address: string;
};

export type Friend = {
  id: string;
  name: string;
  avatar: ImageSourcePropType;
  studyingAt?: string;          // ? = optional; missing if they're not studying
  studyingForMin?: number;      // 74 → "1h 14m"
};

export type StudySession = {
  id: string;
  spot: Pick<Spot, 'id' | 'name' | 'image'>;  // just these 3 fields of a Spot
  project?: string;             // "Dormant"
  projectTag?: string;          // "Spark Work"
  notes?: string;
  startedAt: string;            // ISO date, e.g. "2026-11-29T19:15:00.000Z"
  endedAt: string | null;       // null = still running
pausedSeconds: number;        // total time spent paused (already finished pauses)
  pausedAt: string | null;      // when the current pause started; null = running
};

export type HomeStats = { streakDays: number; hoursThisWeek: number };

export type HoursRange = 'week' | 'month' | 'all';

export type HoursSummary = {
  totalHours: number;
  changePct: number;                         // -13 → "-13% from last week"
  bars: { label: string; hours: number }[];  // one per bar in the chart
};

export type FriendActivity = {
  id: string;
  avatar: ImageSourcePropType;
  text: string;
  detail: string;
  ago: string;
};

export type WeeklyRecap = { yourHours: number; friendAverage: number };

// ---------- Adding friends ----------

// How you're connected to someone, from your side
export type FriendStatus =
  | 'none'       // not connected → show "Add"
  | 'requested'  // you sent a request → show "Requested" (can cancel with removeFriend)
  | 'incoming'   // they sent you a request → show "Accept"
  | 'friends';   // already friends

export type UserSearchResult = {
  id: string;
  name: string;
  avatar: ImageSourcePropType;
  status: FriendStatus;
};

export type FriendRequest = {
  id: string;                   // the user who sent it; pass to acceptFriendRequest / removeFriend
  name: string;
  avatar: ImageSourcePropType;
  ago: string;                  // "2h ago"
};