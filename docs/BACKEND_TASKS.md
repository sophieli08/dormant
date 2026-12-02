# Backend tasks

Your job is to make the app real. The frontend is built against fake data in two files:

- **`src/lib/api.ts`**: every data function (spots, sessions, stats, friends)
- **`src/lib/auth.tsx`**: log in, sign up, password reset, log out

Replace the insides of those functions with Supabase calls. **Keep each function's name, arguments, and return type** (defined in `src/types/index.ts`), and the screens will just work. If you need to change a type, tell the frontend person first.

Stack: [Supabase](https://supabase.com) (Postgres database, auth, storage, realtime). Docs: https://supabase.com/docs

Work in small branches (`backend/schema`, `backend/auth`, …) and open a PR for each task.

---

## Status (Dec 2026)

Tasks 1–13 and live updates are built: every function in `api.ts` and `auth.tsx` uses Supabase, all SQL is in `supabase/migrations/` (001–021; run any that haven't been run in the dashboard yet), and email sending works (see [Email setup](#email-setup-done)), so anyone with a Penn email can sign up. **What's left:**

| | What | Who |
|---|---|---|
| 1 | **Glance at Advisors → Security.** The migrations were checked (Dec 2026) and should raise nothing: every table has RLS, every function has a fixed `search_path`, `spot_status` runs as the invoker, `pgcrypto` is in `extensions`, no bucket allows listing. Expected leftovers: *"RLS enabled, no policy"* on `login_attempts` (on purpose: only `email_for_login` uses it) and auth tips like *leaked password protection* (Pro plan only). Anything else: send a screenshot to the team. | Admin |
| 2 | **Two-account test** (Final checklist at the bottom) | Anyone with two Penn accounts that are friends |
| 3 | **Green Open Lounge (Hill)** isn't in `seed.sql` yet (Task 5). Add it with its address, hours, latitude/longitude and a photo in `spot-photos`. | Anyone (SQL Editor + Storage) |

---

## Email setup (done)

Sign-up and password reset send a **6-digit code** by email (not a link: Penn's Outlook scanner opens links before the student does and uses them up). Emails go through **[Brevo](https://www.brevo.com)** (free, about 300 a day), because Supabase's built-in sender only emails people on the Supabase team. Set up Dec 2026. Keep the Brevo login and SMTP key out of the repo and group chats.

Only an **Owner or Administrator** of the Supabase organization can change these settings (for a Developer, "Enable custom SMTP" is grayed out). Make someone an Administrator: organization name (top left) → **Team** → change their role.

**What's configured:**

- **Brevo → Settings → Senders:** a verified **Gmail** sender named `Dormant`. Brevo sends from `<that username>@<account number>.brevosend.com` automatically, which passes Gmail's and Outlook's checks. Its "Freemail domain is not recommended" and "DKIM: Default" warnings are expected. **Don't use a `@upenn.edu` sender:** Penn's email rules (DMARC) don't allow Brevo to send as Penn, so codes would land in Junk or never arrive.
- **Brevo → Settings → SMTP & API → SMTP:** an SMTP key named `Supabase`.
- **Supabase → Authentication → Emails → SMTP Settings:** custom SMTP on. Host `smtp-relay.brevo.com`, port `587`, username = the Brevo SMTP **Login**, password = the SMTP key, sender name `Dormant`, sender email = the Gmail sender above.
- **Authentication → Rate Limits:** emails per hour `100` (Supabase's default is very low even with custom SMTP).
- **Authentication → Sign In / Providers → Email:** Confirm email **on**, Email OTP Length `6`, Email OTP Expiration `3600`. **Keep the length at 6:** the app's code box only takes 6 digits, and newer Supabase projects default to 8, which would lock people out (Dec 2026: a friend got an 8-digit code until this was set).
- **Authentication → Emails → Templates:**
  - **Confirm signup:** Subject `Your Dormant code`, Body = `supabase/templates/confirmation.html`
  - **Reset Password:** Subject `Reset your Dormant password`, Body = `supabase/templates/recovery.html`
  - `{{ .Token }}` in the templates is where the code goes.

**In the app:** sign up → `verify.tsx` (type the code; Resend code with a 60 s wait) → logged in. Login offers "Enter your code" if the email isn't confirmed. Forgot password → `reset-password.tsx` (code → new password → log in again).

**If emails stop arriving:**
- Supabase → **Logs → Auth** shows SMTP errors; Brevo → **Transactional → Logs** shows what Brevo sent.
- Students should check **Junk**.
- An SMTP key that was deleted or regenerated in Brevo has to be pasted into Supabase's SMTP Settings again.
- Brevo's free plan allows about 300 emails a day; Supabase's rate limit is 100 an hour.

---

## Task 1 — Set up Supabase

- [x] Create a free Supabase project. Invite your teammate to it (Organization → Team).
- [x] Install the client: `npx expo install @supabase/supabase-js @react-native-async-storage/async-storage`
- [x] Create `.env` (not committed) and `.env.example` (committed, blank values):
  ```
  EXPO_PUBLIC_SUPABASE_URL=
  EXPO_PUBLIC_SUPABASE_ANON_KEY=
  ```
  Use the project URL and the anon / publishable key from Project Settings → API. **Never** put the `service_role` / secret key in the app.
- [x] Create `src/lib/supabase.ts`:
  ```ts
  import 'react-native-url-polyfill/auto';
  import AsyncStorage from '@react-native-async-storage/async-storage';
  import { createClient } from '@supabase/supabase-js';

  export const supabase = createClient(
    process.env.EXPO_PUBLIC_SUPABASE_URL!,
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } },
  );
  ```
  (`npx expo install react-native-url-polyfill` too.)
- [x] Save every SQL change as a file in `supabase/migrations/` so the schema is in git, not only in the dashboard.

**Done when:** the app starts with your `.env` and `supabase.from('spots').select()` doesn't error.

---

## Task 2 — Database tables

Starting point. Adjust as needed.

```sql
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  about text,
  image_url text,
  address text,
  latitude double precision,
  longitude double precision,
  opens_at time,
  closes_at time,
  features text[] not null default '{}'   -- 'wifi','outlets','open_seating','group_rooms','quiet'
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id uuid not null references public.spots,
  project text,                            -- "Dormant"
  project_tag text,                        -- "Spark Work"
  notes text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,                    -- null = in progress
  paused_seconds int not null default 0,   -- total of finished pauses
  paused_at timestamptz                    -- null = running; set while paused
);
-- a user can only have one session running at a time
create unique index one_active_session on public.study_sessions (user_id) where ended_at is null;

create table public.friendships (
  user_id uuid not null references public.profiles on delete cascade,
  friend_id uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id)
);
```

**Done when:** all tables exist and the SQL is in `supabase/migrations/`.

---

## Task 3 — Security rules (RLS)

Without these, anyone with the app could read or change everyone's data. Turn on Row Level Security for every table and add policies:

- [x] `profiles`: logged-in users can read all profiles; users can update only their own.
- [x] `spots`: logged-in users can read; nobody can write from the app (you add spots from the dashboard).
- [x] `study_sessions`: users can insert/update only their own; users can read their own **and their accepted friends'** sessions.
- [x] `friendships`: users can see and create rows where they're `user_id` or `friend_id`; only the `friend_id` side can accept.

Tip: write a helper function `public.are_friends(a uuid, b uuid) returns boolean` and use it in the policies.

**Done when:** logged in as user A, you can't read user B's sessions unless A and B are friends. Test it with two accounts.

---

## Task 4 — Auth (Penn emails only)

- [x] **Block non-Penn emails on the server.** The app checks too, but that check can be bypassed. This one can't:
  ```sql
  create or replace function public.enforce_penn_email()
  returns trigger language plpgsql security definer set search_path = '' as $$
  begin
    if new.email !~* '@([a-z0-9-]+\.)*upenn\.edu$' then
      raise exception 'Please sign up with your Penn email (@upenn.edu)';
    end if;
    return new;
  end; $$;

  create trigger enforce_penn_email
  before insert on auth.users
  for each row execute function public.enforce_penn_email();
  ```
- [x] **Turn on email confirmation** (Authentication → Sign In / Providers → Email → Confirm email). Without it, someone could type a made-up `@upenn.edu` address.
- [x] **Auto-create a profile** when someone signs up:
  ```sql
  create or replace function public.handle_new_user()
  returns trigger language plpgsql security definer set search_path = '' as $$
  begin
    insert into public.profiles (id, full_name)
    values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
    return new;
  end; $$;

  create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
  ```
- [x] **Rewrite `src/lib/auth.tsx`** with Supabase:
  - `signUp` → `supabase.auth.signUp({ email, password, options: { data: { full_name: name } } })`
  - `signIn` → `supabase.auth.signInWithPassword(...)`
  - `signOut` → `supabase.auth.signOut()`
  - `sendPasswordReset` → `supabase.auth.resetPasswordForEmail(email)` (emails a 6-digit code)
  - Set `user` from `supabase.auth.getSession()` on start and `supabase.auth.onAuthStateChange(...)` after that, so users stay logged in after closing the app.
  - Throw readable errors. The screens show `error.message` to the user.
- [x] **6-digit codes instead of links, and custom email sending (Brevo).** See [Email setup](#email-setup-done).

**Done when:**
- `you@gmail.com` can't sign up (error shows in the app)
- `you@seas.upenn.edu` gets a confirmation email, can log in after confirming, and stays logged in after restarting the app
- Password reset works end to end

---

## Task 5 — Study spots data

- [x] Create a public Storage bucket `spot-photos` and upload the spot photos (export them from Figma).
- [x] Add real rows to `spots`: Tangen Hall, Van Pelt-Dietrich Library Center, Biotech Commons, Huntsman Hall, Green Open Lounge (Hill), plus any others you want. Include real addresses, hours, and latitude/longitude. *7 spots are in; **Green Open Lounge (Hill) is still missing.***
- [x] Save the inserts as `supabase/seed.sql`.

**Different hours on different days** (migration `20261201000018_weekly_hours.sql`): `opens_at` / `closes_at` are a spot's usual hours. For days that differ, set `weekly_hours` (Table Editor or SQL), listing only those days:

```sql
update public.spots
   set weekly_hours = '{"fri": ["08:00", "22:00"], "sat": ["10:00", "18:00"], "sun": null}'
 where name = 'Van Pelt-Dietrich Library Center';
```

- `"sat": ["10:00", "18:00"]` = 10 AM–6 PM on Saturdays. Closing after midnight is fine (`["08:00", "02:00"]`).
- `"sun": null` = closed on Sundays.
- Days: `mon tue wed thu fri sat sun`; days left out use the usual hours. Philadelphia time, 24-hour.
- "Open now" (`spot_is_open`) follows each day's hours, including spots still open from the night before. The spot page shows today's hours and the whole week when you tap **Hours**.

**Done when:** the Explore screen shows real spots with photos.

---

## Task 6 — Replace `src/lib/api.ts`, one function at a time

Do them in this order. Each one can be its own PR. Update the "STATUS" comment at the top of `api.ts` as you go.

| Function | What it should do |
|---|---|
| `getSpots(search)` | Select spots, filter with `.ilike('name', `%${search}%`)`. Add `studyingCount` (Task 7). Convert `image_url` → `image: { uri }`. Return `isOpen` (from `opens_at`/`closes_at`) and `features` (including `'quiet'`): the Explore filter chips filter on the phone using these. |
| `getSpot(id)` | One spot by id, same shape. Compute `isOpen` from `opens_at`/`closes_at`. |
| `startSession(spotId, project, mode)` | Insert into `study_sessions` with `mode` (`'open'` or `'focus'`; column added in `20261201000007_session_mode.sql`). If one is already running, the unique index will error, so show a clear message. Return `mode` in every session (`getActiveSession`, `getSession`, …). The Pomodoro countdown is worked out on the phone from the elapsed time, so the database only needs the mode. |
| `getActiveSession()` | The current user's row where `ended_at is null`, joined with the spot. |
| `pauseSession(id)` | `supabase.rpc('pause_session', { session_id: id })`. Sets `paused_at = now()` if not already paused. Returns the session row. |
| `resumeSession(id)` | `supabase.rpc('resume_session', { session_id: id })`. Adds the pause to `paused_seconds`, clears `paused_at`. Returns the session row. |
| `skipBreak(id, secondsLeft)` | `supabase.rpc('skip_break', { session_id, seconds_left })`. Focus mode: moves `started_at` back so the current 5-min break ends now and the next 25-min block starts. The server works out how much break is actually left, so it can't add study time. Returns the session. |
| `updateSession(id, { project, projectTag, notes })` | Update `project` / `project_tag` / `notes` on the running session **or a finished one** (the user's own only). Return the session. |
| `endSession(id)` | `supabase.rpc('end_session', { session_id: id })`. Counts any unfinished pause, then sets `ended_at = now()`. |

Pause/resume/end are database functions (in `supabase/migrations/`) so times come from the server clock. The app can't write `started_at`, `ended_at`, `paused_at` or `paused_seconds` directly, so study hours can't be faked.
| `getSession(id)` | One of the user's finished sessions, joined with the spot (name + photo). Used by the session detail screen. |
| `deleteSession(id)` | Deletes one of the user's own finished sessions. |
| `getRecentSessions()` | The user's last 10 finished sessions with spot name and photo. |
| `getSessionsOnDay(day)` | The user's sessions that started on `day` (`"2026-11-05"`, `America/New_York`), earliest first. Shown when you tap a day in the Month view. |
| `getSessionHistory(next?)` | All finished sessions, newest first, 20 per page: `{ sessions, next }`. `next` is the last row's `started_at` (pass it back for the following page), or `null` on the last page. Used by the "All sessions" screen. |
| `getHomeStats()` | Day streak and hours this week (Task 8). |
| `getHours('week')` | This week (Mon–Sun, `America/New_York`): total hours, % change vs last week, and one bar per day. `changePct` is `null` when last week had no studying. Only `'week'` is used now. |
| `getMonthSummary()` | This month: `month` (`"2026-11"`, worked out in the app), `monthLabel` ("November"), `compareLabel` ("vs October"), `totalHours`, `changePct` vs last month (`null` if last month had no studying), `firstWeekday` of the 1st (0 = Monday), `days` (hours per day, `days[0]` = the 1st), `daySpots` (the spot with the most hours each day, `null` if none; shown when you tap a day), and `bySpot` (hours per spot, most first). See the `MonthSummary` type. |
| `getAllTimeSummary()` | Since the first session: `sinceLabel`, `totalHours`, `sessions` (count), `longestStreakDays`, `longestSessionHours`, `averageSessionHours`, and `favoriteSpot` (most hours: name, photo, hours). See the `AllTimeSummary` type. |
| `getFriendsStudying()` | Accepted friends with an active session, plus spot name and minutes so far. |
| `getFriendActivity()` | Friends' recently finished sessions, newest first. Each item: `people` (1–2 friends with `name` + `avatar`; 2 when they studied at the same spot at overlapping times), `action` ("completed a study session"), `detail` ("3.2h @ Biotech Commons · Designing Dormant"), `ago` ("4h ago"). See the `FriendActivity` type. |
| `getLeaderboard()` | You + your accepted friends with their study hours this week (Monday–Sunday, `America/New_York`, the same week as Home and the Sessions chart), most hours first. Each entry: `id`, `name` (first name; yours is `"You"`), `avatar` (from `profiles.avatar_url`), `hours`, `isYou`. See the `LeaderboardEntry` type. |

Session length = `ended_at - started_at - paused_seconds`.

Map columns to the `StudySession` type: `project_tag` → `projectTag`, `paused_seconds` → `pausedSeconds`, `paused_at` → `pausedAt`, `started_at` → `startedAt`, `ended_at` → `endedAt`. The timer screen computes elapsed time from `startedAt`, `pausedSeconds` and `pausedAt`, so a paused session stays paused after the app restarts.

**Done when:** `src/lib/mock.ts` isn't imported anywhere and can be deleted. ✅ Done: every function in `api.ts` uses Supabase and `mock.ts` is deleted. Month / All-time / leaderboard / skip break are database functions in `20261201000010_focus_month_alltime_leaderboard.sql`.

---

## Task 7 — "N studying here" counts

- [x] `studyingCount` for a spot = number of sessions at that spot where `ended_at is null`. A database view is easiest: *(done as `spot_status`, migrations 008 and 011)*
  ```sql
  create view public.spot_counts with (security_invoker = false) as
  select spot_id, count(*)::int as studying_count
  from public.study_sessions where ended_at is null group by spot_id;
  ```
  (This view only exposes counts, not who is studying, so it's fine for it to bypass RLS.)
- [x] Auto-end forgotten sessions: if someone leaves a session running for over 12 hours, end it. Either check on app open, or use a scheduled job (Supabase → Integrations → Cron). *(done on app open: `end_my_stale_sessions`, migration 009)*
- [x] **Live updates** (migration `20261201000017_live_updates.sql`, `src/lib/live.ts`):
  - **Friends studying now / Friend activity / leaderboard:** `study_sessions` is in the `supabase_realtime` publication; the app listens for changes (`useLiveSessions`). Realtime applies RLS, so you only hear about your own and your friends' sessions, and not a hidden friend's running one.
  - **"N studying" on spots:** a trigger (`announce_spot_change`) sends `spot_changed` on the public broadcast channel `spot-counts` when a session starts, ends or is deleted. It carries only the spot id, never who. The app reloads the counts (`useLiveSpotCounts`) on Home, Explore and the spot page. If the broadcast ever fails, sessions still save (the trigger ignores its own errors).
  - Changes close together cause one reload (0.8 s).

---

## Task 8 — Stats (streak, weekly hours, chart)

Write these as Postgres functions and call them with `supabase.rpc('function_name', {...})`. This is faster and simpler than downloading every session to the phone.

- [x] `get_home_stats()` → `{ streak_days, hours_this_week }`. A streak = consecutive days (ending today or yesterday) with at least one finished session. Use the `America/New_York` timezone when grouping by day.
- [x] `get_hours(range text)` → total, % change vs. the previous period, and per-bar totals (Mon–Sun for week, weeks for month, months for all).
Every "this week" in the app is **Monday–Sunday in `America/New_York`**: Home, the Sessions chart and the leaderboard (`20261201000012_week_and_goal_cleanup.sql` moved the leaderboard from Sunday–Saturday). The weekly recap was dropped; the Friends tab works out the friend average from the leaderboard.

**Done when:** after a few test sessions, the Home stats, Sessions chart, and leaderboard match what you'd calculate by hand.

---

## Task 9 — Friends

The Figma file shows friends but no screen for *adding* friends yet. Agree with the frontend person on a simple one (e.g. search by name or Penn email → "Add", and a list of requests → "Accept").

- [x] Add to `api.ts`: `searchUsers(query)`, `sendFriendRequest(userId)`, `getFriendRequests()`, `acceptFriendRequest(userId)`
- [x] Only return users who are signed up (and therefore confirmed Penn emails).

**For the frontend — what's ready in `api.ts`** (types are in `src/types/index.ts`):

| Function | Returns / does |
|---|---|
| `searchUsers(query)` | `UserSearchResult[]`: people whose **username** contains the search (2+ characters, `@` optional), exact match first, each with `status`: `'none'` → show "Add", `'requested'` → "Requested", `'incoming'` → "Accept", `'friends'` |
| `sendFriendRequest(userId)` | Sends a request. If they already sent you one, accepts it instead. |
| `getFriendRequests()` | `FriendRequest[]`: requests sent to you, newest first (`id`, `name`, `avatar`, `ago`) |
| `acceptFriendRequest(userId)` | Accepts their request |
| `removeFriend(userId)` | Declines a request, cancels yours, or unfriends |
| `getFriends()` | `Friend[]`: all your friends; `studyingAt` / `studyingForMin` set if they're studying now |
| `getFriendsStudying()` | `Friend[]`: only friends studying now, longest first |
| `getFriendActivity()` | `FriendActivity[]`: friends' finished sessions (two friends at the same spot at the same time become one item), newest first |
| `getLeaderboard()` | `LeaderboardEntry[]`: you + friends, hours this week (Mon–Sun), most first |

People without a profile photo get `assets/images/profile.png` as their avatar.

**Developers are everyone's friends** (migration `20261201000019_dev_friends.sql`): when a profile is created at sign-up, `befriend_developers` adds an accepted friendship with every username in `auto_friend_usernames` (`ryan`, `sophie`, `kevin`). Change the list in the SQL Editor (`insert into public.auto_friend_usernames (username) values ('newdev');` / `delete … where username = '…'`). Usernames nobody has are skipped; it never blocks a sign-up.

**Frontend:** the Add friends screen (`src/app/add-friends.tsx`, the person+ button on the Friends tab) uses all of the above.

---

## Task 10 — Timelapse sharing (done)

Migration `20261201000015_timelapse_sharing.sql`:

- [x] **Private** Storage bucket `timelapses`. Files at `<user_id>/<session_id>/0001.jpg`.
- [x] Storage policies: you can upload, replace and delete only inside your own `<user_id>/` folder; you and your accepted friends can read it (`can_see_timelapse`, which uses `are_friends`).
- [x] `study_sessions.timelapse_frames int` (null = not shared).
- [x] `api.ts`: `shareTimelapse(sessionId, frameUris, onProgress)` uploads up to 240 photos (evenly spaced, 480px wide), `unshareTimelapse(sessionId)`, `getSharedTimelapse(sessionId)` returns signed links (1 hour).
- [x] Deleting a session or your account deletes its uploaded photos (`deleteSession`, `deleteMyAccount`).

Sharing is per session: "Share with friends" on the post-session recap and on session detail. Friends see "Watch timelapse" on that session in Friend activity (`FriendActivity.timelapse`).

**Done when:** a friend can watch your timelapse from Friend Activity, and someone who isn't your friend gets an error.

---

## Task 11 — Profile settings (done)

Migration `20261201000013_profile_settings.sql` (run it before using the app from this branch: the app reads the new columns):

- `profiles`: `focus_minutes` / `break_minutes` (default 25 / 5), `default_spot_id`, `share_studying` (default true). The app may update these.
- `study_sessions`: `focus_minutes` / `break_minutes`, copied from your profile by a trigger when a session starts, so changing the setting mid-session doesn't move the countdown. `skip_break` uses them instead of 25/5.
- **Who sees where I study:** the read policy on `study_sessions` now hides a friend's *running* session unless they share it. Finished sessions (Friend activity) stay visible to friends. Spot counts are unaffected.
- `delete_my_account()`: deletes your login; profile, sessions and friendships go with it (on delete cascade). The app deletes your avatar files first.

New in `api.ts`: `updateMySettings`, `getProfileStats`, `deleteMyAccount`, `getPerson` (invite links / QR codes). `getMyProfile` also returns `memberSince`, `focusMinutes`, `breakMinutes`, `defaultSpotId`, `shareStudying`.

Kept on the phone instead (`src/lib/settings.ts`): Appearance, Block & break alerts, Timelapse on/off.

---

## Task 12 — Usernames (done)

Migration `20261201000014_usernames.sql`. You sign up with your Penn email but pick any free username (not your name); friends search by it.

- `profiles.username`: lowercase, 3–20 letters / numbers / `_` / `.`, starting with a letter or number. Unique. `null` = not picked yet (accounts from before usernames); the app asks them on Profile and Add friends.
- `username_available(name)`: callable before logging in, so the sign-up form checks as you type.
- `handle_new_user` copies `username` from the sign-up form. If it was taken in the meantime, the account is still created without one (sign-up never fails over a username).
- New in `api.ts`: `usernameAvailable`, `updateMyUsername` (a taken name gives "@x is taken"). `signUp` in `auth.tsx` takes the username.

---

## Task 13 — Log in with a username (done)

Migration `20261201000016_username_login.sql`. The login screen takes a Penn email **or** a username (`@` optional).

- `email_for_login(p_username, p_password)` returns the email for a username **only if the password is right**, so nobody can look up someone's Penn email from their username. The app then logs in with that email as usual (`signIn` in `auth.tsx`).
- 10 wrong tries for a username in 15 minutes → "Too many attempts" (table `login_attempts`, which the app can't read).
- Everyone must have a username: sign-up requires one (checked as you type and again before the account is made), and accounts without one (made before usernames) see "Choose your username" right after logging in (`ChooseUsername`, shown from `app/_layout.tsx`).

---

## Task 14 — Topics (done)

Migrations `20261201000020_topics.sql` and `20261201000021_multiple_topics.sql`. "What are you working on?" is one or more **topics**: your own reusable labels (a class, a project, lunch…) instead of typed text.

- `topics` (one per name per person, any capitalization; name 1–30 characters; a color). You and your friends can read them (names show in Friend activity); only you can add, rename, recolor or delete yours.
- `session_topics` links sessions and topics (up to 5 per session). The app can only read it; `set_session_topics(session_id, topic_ids)` replaces a session's topics, allows only your own session and topics, and sets `last_used_at` so the picker lists the most recently used first. Friends see a session's topics when they can see the session (not a hidden friend's running one). Deleting a topic unlinks it; the sessions stay.
- `get_topic_hours(range)` ('week' Mon–Sun, 'month', 'all'): your hours per topic, most first, plus time with no topic (`id` null). A session with several topics counts toward each. Shown as **By topic** on the Sessions tab.
- `api.ts`: `getMyTopics`, `createTopic` (next color from `TOPIC_COLORS`; a name you already have returns that topic), `deleteTopic`, `getTopicHours`; `startSession(…, topicIds)` and `updateSession(id, { topicIds })`.
- Older sessions keep their typed `project` / `project_tag` text, shown when there are no topics.

---

## Stretch goals

- [x] **Real distances:** spot cards, Explore (closest first) and the spot page show miles from where you are (`useMyLocation` + `withDistances` in `src/lib/spots.ts`). Only when location is already allowed; it never asks just for this. Without it, no distance is shown. Spots need `latitude` / `longitude` (all 7 in `seed.sql` have them).
- [x] **Profile photos:** frontend done (Profile screen + `getMyProfile` / `updateAvatar` / `removeAvatar` in `api.ts`, already talking to Supabase). `supabase/migrations/20261201000005_avatars.sql` (the public `avatars` bucket; each user can only change files in their own `<user_id>/` folder) has been run. Friends' pictures come from `profiles.avatar_url` everywhere (studying now, activity, leaderboard).
- [x] **Edit your name:** `updateMyName` in `api.ts` (updates `profiles.full_name` and the login's `full_name`).
- **Weekly goal: dropped.** `20261201000012_week_and_goal_cleanup.sql` removes `profiles.weekly_goal_hours`.

## Final checklist

- [x] Every table has RLS on (checked in the migrations, Dec 2026). *Admin: glance at Advisors → Security now and then (Status item 1).*
- [x] No secrets in git (`git log -p | grep -i service_role` finds nothing)
- [x] All SQL is in `supabase/migrations/` and `supabase/seed.sql`
- [ ] Tested with two real Penn accounts who are friends with each other (A and B), plus one that isn't (C):
  - A starts a session: B sees A in "Now studying"; C doesn't.
  - A sets Profile → Who sees where I study → **Only me**: A disappears from B's "Now studying".
  - A shares a timelapse: B can watch it from Friend activity; C can't.
  - The leaderboard and Friend activity show the right people and hours.
