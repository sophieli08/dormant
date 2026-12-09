import type { ImageSourcePropType } from 'react-native';
import type { Song } from '@/lib/songs';

export type Feature = 'wifi' | 'outlets' | 'open_seating' | 'group_rooms' | 'quiet';

// Filter chips on Explore: 'open_now' checks the hours, the rest are features
export type SpotFilter = 'open_now' | 'quiet' | 'outlets' | 'group_rooms';

export type Spot = {
  id: string;
  name: string;                 // full name: "Van Pelt-Dietrich Library Center"
  shortName: string;            // on Home cards: "Van Pelt Library"
  image: ImageSourcePropType;   // fake: require('...')   real: { uri: 'https://...' }
  distanceMi: number;           // 0.4 from where you are (0 = we don't know where you are: not shown)
  studyingCount: number;        // 80 → shown as "80+ studying"
  about: string;
  features: Feature[];
  todayHours: string;           // today in Philadelphia: "8:00 AM – 2:00 AM", "Open 24 hours" or "Closed today"
  week: { day: string; hours: string }[]; // Mon → Sun: { day: 'Sat', hours: '10:00 AM – 6:00 PM' }, hours can be 'Closed'
  isOpen: boolean;
  address: string;
  latitude: number | null;      // for "nearest spot" (null = location not entered yet)
  longitude: number | null;
  building: string | null;      // spots in the same place share it ("Hill College House"); null = on its own
  mine: boolean;                // a spot you added just for yourself (or your dorm)
  isDorm: boolean;              // your "My dorm" spot (Profile → Dorm)
  housemates?: string[];        // your dorm only: friends studying in their own dorm in the same house right now ("Ryan")
};

export type CollegeHouse = { name: string; shortName: string; firstYear: boolean };

export type Friend = {
  id: string;
  name: string;
  username?: string | null;     // "sophie.li" (shown as @sophie.li); null = hasn't picked one
  avatar: ImageSourcePropType;
  studyingAt?: string;          // ? = optional; missing if they're not studying (paused counts as not)
  studyingAtId?: string;        // that spot's id: compare this, not the name (every dorm is "My dorm · Hill")
  studyingForMin?: number;      // 74 → "1h 14m"
};

// 'open' = study as long as you like; 'focus' = Pomodoro: 25 min focus + 5 min break, repeating
export type StudyMode = 'open' | 'focus';

export type StudySession = {
  id: string;
  userId: string;
  spot: Pick<Spot, 'id' | 'name' | 'image'> & Partial<Pick<Spot, 'latitude' | 'longitude'>>; // where it is: ends it when you leave (StillStudying.tsx)
  topics: Topic[];              // what you worked on (your own reusable labels); [] = none picked
  stops?: SessionStop[];        // moved during the session: each place, in order ([] or missing = all at spot)
  project?: string;             // older sessions: typed text from before topics ("Dormant")
  projectTag?: string;          // older sessions: "Spark Work"
  notes?: string;               // your own notes on the session (session page)
  caption?: string;             // the timelapse's caption, shown with it in the feed
  startedAt: string;            // ISO date, e.g. "2026-11-29T19:15:00.000Z"
  endedAt: string | null;       // null = still running
  mode?: StudyMode;             // missing = 'open'
  pausedSeconds: number;        // total time spent paused (already finished pauses)
  pausedAt: string | null;      // when the current pause started; null = running
  sharedFrames?: number | null; // timelapse photos shared with friends (null/missing = not shared)
  focusMinutes?: number;        // focus mode: minutes per focus block (missing = 25)
  breakMinutes?: number;        // focus mode: minutes per break (missing = 5)
  mates: SessionMate[];         // friends tagged as working with you ("with Shaurya"); [] = nobody
};

// A place a session moved to: from `studiedFrom` seconds studied on, the time counts there (spotTimes in format.ts)
export type SessionStop = { spotId: string; name: string; studiedFrom: number };

// A friend tagged on a session: you were working together (20261204000055_studying_together.sql)
export type SessionMate = { id: string; name: string; avatar: ImageSourcePropType; isYou?: boolean };

// One of your topics: a reusable label for what you work on ("CIS 1200", "Lunch", "Dormant")
export type Topic = { id: string; name: string; color: string };

// Sessions tab "By topic": hours per topic in the chosen range (topic null = sessions without one)
export type TopicHours = { topic: Topic | null; hours: number };

export type HomeStats = { streakDays: number; hoursThisWeek: number };

export type HoursRange = 'week' | 'month' | 'all';

export type HoursSummary = {
  totalHours: number;
  changePct: number | null;                  // -13 → "↓ 13% vs last week"; null = nothing to compare with (first week)
  bars: { label: string; hours: number }[];  // one per bar in the chart
};

// Sessions tab, "Month": a calendar of hours per day + where the time went
export type MonthSummary = {
  month: string;            // "2026-11": which month, so a tapped day can load its sessions
  monthLabel: string;       // "November"
  compareLabel: string;     // "vs October"
  totalHours: number;
  changePct: number | null; // vs the month before; null = no studying last month to compare with
  firstWeekday: number;     // weekday of the 1st: 0 = Monday … 6 = Sunday
  days: number[];           // hours studied each day; days[0] is the 1st
  daySpots: (string | null)[]; // where you studied most that day (same order as days; null = no studying)
  bySpot: { name: string; hours: number }[]; // most first
};

// Sessions tab, "All": lifetime stats
export type AllTimeSummary = {
  sinceLabel: string;       // "Since September"
  totalHours: number;
  sessions: number;
  longestStreakDays: number;
  longestSessionHours: number;
  averageSessionHours: number;
  favoriteSpot: { name: string; image: ImageSourcePropType; hours: number } | null;
};

export type FriendActivity = {
  id: string;                   // the session's id
  // 1 person, or 2 who tagged each other: each with their own session, time and timelapse
  people: { id: string; name: string; avatar: ImageSourcePropType; sessionId: string; duration: string; timelapse: boolean }[];
  timelapse: boolean;           // any of them shared a timelapse of it
  action: string;               // "completed a study session"
  detail: string;               // "3h 10m @ Biotech Commons · Designing Dormant", "Ryan 3h · Carol 2h @ …"
  ago: string;                  // "4h ago"
};

export type Profile = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null; // null = no picture yet (show the default)
  username: string | null;  // what friends search for; null = not picked yet (the app asks)
  memberSince: string;      // ISO date the account was made
  focusMinutes: number;     // focus mode lengths for new sessions: 25
  breakMinutes: number;     // 5
  defaultSpotId: string | null; // "Lock in" opens this spot; null = pick one on Explore
  shareStudying: boolean;   // true = friends can see where you're studying right now
};

// Settings saved on your profile (the rest are on the phone, see src/lib/settings.ts)
export type ProfileSettings = Pick<Profile, 'focusMinutes' | 'breakMinutes' | 'defaultSpotId' | 'shareStudying'>;

// The three numbers at the top of Profile
export type ProfileStats = { totalHours: number; streakDays: number; friends: number };

export type LeaderboardEntry = {
  id: string;
  name: string;                 // first name, or "You"
  avatar: ImageSourcePropType;
  hours: number;                // study hours this week
  isYou: boolean;
};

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
  username: string | null;      // shown as @username, so two people with the same name are easy to tell apart
  avatar: ImageSourcePropType;
  status: FriendStatus;
};

// Add friends → People at Penn: someone you could add, and how many friends you share
export type PersonToAdd = UserSearchResult & {
  mutuals: number;
  mutualNames: string[];         // the first 2 ("Bryan", "Evan")
  groupNames: string[];          // groups you're both in, the first 2 ("bome")
};

export type FriendRequest = {
  id: string;                   // the user who sent it; pass to acceptFriendRequest / removeFriend
  name: string;
  username: string | null;
  avatar: ImageSourcePropType;
  ago: string;                  // "2h ago"
};
// ---------- Study plans ----------

// What someone answered to a plan ('invited' = hasn't answered yet). The host is always 'going'.
export type PlanStatus = 'invited' | 'going' | 'maybe' | 'declined';

export type PlanPerson = {
  id: string;
  name: string;
  avatar: ImageSourcePropType;
  status: PlanStatus;
  isHost: boolean;
  isYou: boolean;
  topics: Topic[];              // what they're working on at this plan (each person picks their own)
};

export type Plan = {
  id: string;
  title: string;                // "Midterm grind"
  spot: Pick<Spot, 'id' | 'name' | 'shortName' | 'image' | 'week' | 'address'>;
  myTopics: Topic[];            // what you're working on at it (everyone picks their own; see PlanPerson.topics)
  startsAt: string;             // ISO
  endsAt: string;
  host: PlanPerson;
  people: PlanPerson[];         // everyone invited, host first, then Going, Maybe, not answered, Can't
  myStatus: PlanStatus;
  isHost: boolean;              // you made it
  invitedAt: string;            // when you were invited ("Ryan invited you 2h ago"), or asked again after a reschedule
  movedFrom: string | null;     // the start time before the host last rescheduled it ("was Thu 8 PM"); null = never moved
  movedFromSpot: string | null; // the spot before the host last moved it ("Moved from Van Pelt"); null = never moved
  group: { id: string; name: string | null } | null; // a plan for a group (name null = you're not in it); null = just people
};

// A finished session in the friends' feed or your Sessions feed.
export type FeedPost = {
  session: StudySession;
  author: { id: string; name: string; avatar: ImageSourcePropType; isYou: boolean };
  cover: string | null;         // a photo from the middle of the timelapse (a link that works for an hour)
  video: string | null;         // the shared timelapse video, if it's one (a link that works for an hour)
  linksUntil: number;           // when cover and video links stop working (ms): load fresh ones after
  song: Song | null;            // the song picked for the session: plays while the timelapse is on screen
  comments: number;
  reactions: PostReaction[];    // every reaction, newest first (chips group them by emoji)
  ago: string;                  // "3h ago" (when the session ended)
};

export type PostComment = {
  id: string;
  author: { id: string; name: string; avatar: ImageSourcePropType };
  body: string;
  ago: string;                  // "20m"
  isYou: boolean;
  canDelete: boolean;           // yours, or anyone's on your own post
  parentId: string | null;      // a reply: the top-level comment whose thread it's in (null = top-level)
  replyTo: { name: string; body: string } | null; // the reply answered, when it isn't the thread's own comment (and still exists)
  likes: number;
  likedByMe: boolean;
  likedByCreator: boolean;      // the person who posted the timelapse liked it ("♥ by Ryan")
};

// An emoji someone put on a timelapse post (Slack-style: several each, one of every kind; double tap = ❤️)
export type PostReaction = { userId: string; name: string; avatar: ImageSourcePropType; emoji: string; isYou: boolean };

// The Notifications page (the bell on Home)
export type NotificationKind =
  | 'comment'         // commented on your timelapse
  | 'reply'           // replied to your comment
  | 'also'            // also commented on a friend's timelapse after you
  | 'comment_like'    // liked your comment (body = your comment)
  | 'reaction'        // reacted to your timelapse (emoji)
  | 'friend_request'  // sent you a friend request (still waiting: Accept / Delete)
  | 'now_friends'     // you accepted their request
  | 'friend_accepted' // accepted your request
  | 'tagged'          // tagged you on their session: you were working together (body = the spot)
  | 'joined'          // the Dormant team only: someone new signed up (and is auto-friended with you)
  | 'group_invite'    // invited you to a group (body = the group's name; Join / Decline)
  | 'group_request'   // asked to join your group with its link (body = the group's name; Let in / No)
  | 'spot_pitch';     // the team (Sophie): someone pitched a spot for everyone's list (body = the spot's name)

export type Notification = {
  id: string;
  kind: NotificationKind;
  sessionId: string | null;     // the post it's about (null for friend requests)
  commentId: string | null;
  author: { id: string; name: string; avatar: ImageSourcePropType }; // who did it
  body: string | null;          // the comment (theirs, or yours they liked)
  emoji: string | null;         // reactions
  ago: string;                  // "20m ago"
  unread: boolean;              // newer than the last time you opened Notifications
  post: { ownerId: string; ownerName: string; isYours: boolean } | null; // whose timelapse it's on (null for friend requests)
  tagId: string | null;         // 'tagged': the tag, for "Add to my hours" and "Remove"
  minutes: number | null;       // 'tagged': how long their session was, once it's over
  claim: TagClaim | null;       // 'tagged': can you add it to your hours? (null = too long ago)
  groupId: string | null;       // 'group_invite', 'group_request': the group
};

// 'running' = they're still going and you aren't timing; 'can_add' = it's over and you weren't
// timing: "Add to my hours"; 'counted' = you were timing there too, or already added it;
// 'elsewhere' = you were timing yourself somewhere else then (so it can't be added: no double counting)
export type TagClaim = 'running' | 'can_add' | 'counted' | 'elsewhere';

export type PlanNote = {
  id: string;
  author: { id: string; name: string; avatar: ImageSourcePropType };
  body: string;
  ago: string;                  // "20m"
  isYou: boolean;
};

// A friend studying at the plan's spot right now
export type PlanPresence = { id: string; name: string; avatar: ImageSourcePropType; minutes: number; isYou: boolean; onBreak?: boolean };

export type PlanRecap = {
  totalMinutes: number;         // everyone's time added up
  focusBlocks: number;
  people: { id: string; name: string; avatar: ImageSourcePropType; minutes: number; isYou: boolean }[]; // most first; only people who studied
  timelapses: { sessionId: string; userId: string; name: string; isYou: boolean; cover: string }[]; // shared timelapses from those sessions (cover = a photo link)
};

// ---------- Messages ----------

export type Gif = { url: string; width: number; height: number; title: string };

// One chat in the Messages list.
export type Conversation = {
  friend: { id: string; name: string; username: string | null; avatar: ImageSourcePropType };
  preview: string;              // "You: see you there", "Sent a GIF", "Invited you to a plan"
  lastAt: string;               // ISO
  ago: string;                  // "5m", "3h", "2d"
  unread: number;               // messages from them you haven't seen
};

export type Message = {
  id: string;
  fromMe: boolean;
  // group chats only: 'event' ("Ryan joined"), 'activity' ("Ryan locked in at Van Pelt"), 'recap' (Monday's)
  kind: 'text' | 'gif' | 'plan' | 'post' | 'event' | 'activity' | 'recap';
  body: string | null;          // text, swear words already starred out
  gif: Gif | null;
  planId: string | null;        // a plan card; null once the plan is cancelled
  sessionId: string | null;     // a 'post' card: the timelapse you were tagged in (or tagged them in, or shared into a group)
  shared?: boolean;             // a 'post' card sent with Send to friends rather than by a tag (DMs)
  at: string;                   // ISO
  unsent: boolean;              // the sender took it back: body and gif are gone
};

// ---------- Groups ----------
// A named circle of people with its own page (hours, leaderboard, history, plans) and group chat.
// 20261205000068_groups.sql

export type GroupMember = {
  id: string;
  name: string;
  username: string | null;
  avatar: ImageSourcePropType;
  status: 'member' | 'invited' | 'requested'; // invited = hasn't joined yet; requested = asked with the link
  isYou: boolean;
  isOwner: boolean;
  invitedByYou: boolean;         // you can take back an invite you sent
  friend: 'friends' | 'sent' | 'received' | 'none' | null; // you and them (null = you); 'sent' = you asked them
  askedAgo: string | null;       // requested: "2h ago"
};

export type GroupJoinMode = 'open' | 'approve'; // the link: join straight away, or ask and wait for a yes

export type Group = {
  id: string;
  name: string;                  // "bome"
  photo: string | null;          // the group photo (a link); null = two of the people in it
  myStatus: 'member' | 'invited' | 'requested';
  isOwner: boolean;              // you can remove people, change settings, hand it on, delete it
  canInvite: boolean;            // you can invite, share the link and let people in
  joinMode: GroupJoinMode;
  ownerOnlyInvites: boolean;
  muteActivity: boolean;         // you hid "Ryan locked in" lines in its chat
  invitedBy: { id: string; name: string } | null; // who invited you (invites)
  invitedAt: string;
  members: GroupMember[];        // members first (longest in first), then invites
  memberCount: number;           // members only
  preview: string | null;        // the chat's last message ("Ryan: see you there"); null = nothing yet
  lastAt: string | null;         // ISO
  ago: string | null;            // "5m"
  unread: number;
};

// Someone in the group studying right now
export type GroupStudying = { id: string; name: string; avatar: ImageSourcePropType; spot: string; spotId: string; minutes: number; isYou: boolean };

// One finished session in a group's history
export type GroupSession = {
  sessionId: string;
  person: { id: string; name: string; avatar: ImageSourcePropType; isYou: boolean };
  spot: string;
  duration: string;              // "1h 20m"
  topics: Topic[];
  endedAt: string;               // ISO (the cursor for the next page)
  ago: string;                   // "3h ago"
  timelapse: boolean;            // shared one
  canWatch: boolean;             // yours or a friend's: timelapses stay friends-only
};

// What an invite link shows before you join (/join/<code>)
export type GroupPreview = {
  id: string;
  name: string;
  photo: string | null;
  joinMode: GroupJoinMode;
  memberCount: number;
  members: { id: string; name: string; avatar: ImageSourcePropType }[]; // a few, your friends first
  friendNames: string[];         // your friends in it ("Ryan", "Carol")
  myStatus: 'member' | 'invited' | 'requested' | null;
};

// An emoji on a group chat message: one per person
export type MessageReaction = { userId: string; name: string; emoji: string; isYou: boolean };

// A timelapse you can watch: yours, a friend's, or one shared into one of your groups
export type SharedTimelapse = {
  sessionId: string;
  author: { id: string; name: string; avatar: ImageSourcePropType; isYou: boolean };
  spot: string;
  duration: string;
  startedAt: string;
  topics: Topic[];
  friend: boolean;               // yours or a friend's: the full post (comments, reactions) opens
  cover: string | null;          // a photo from the middle (a link)
};

// A group chat message: who sent it, for the name and photo beside theirs
// (null sender: Monday's recap), what it replies to, and its reactions.
export type GroupMessage = Message & {
  sender: { id: string; name: string; avatar: ImageSourcePropType } | null;
  replyTo: { id: string; senderName: string; preview: string } | null;
  reactions: MessageReaction[];
};
