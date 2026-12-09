# Backend: what's built

Everything Dormant stores or checks on a server runs on **[Supabase](https://supabase.com)**: Postgres with Row Level Security, Auth, Storage and Realtime. The app has no server of its own. The website calls Supabase directly, and the rules that matter (who can see what, how study time is counted) are enforced in the database, so they hold even if someone edits the app's code in their browser.

- **Schema:** all of it is in `supabase/migrations/` (`20261130000001` onward), applied to the live project. The file names in this doc point to them.
- **App side:** every database call goes through `src/lib/api.ts` (data) and `src/lib/auth.tsx` (accounts). Screens never talk to Supabase directly.
- **Keys:** the app uses only the public anon key (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env`). The service-role key is not in the app or in git.

Times and days are **Philadelphia time** (`America/New_York`) everywhere, and weeks run **Monday to Sunday**.

---

## Accounts

**Penn emails only** (`20261130000003_auth.sql`). A trigger on `auth.users` (`enforce_penn_email`) refuses any email that isn't `@upenn.edu` or a Penn subdomain like `@seas.upenn.edu`, on sign-up and on email change. The app checks too, but the database check is the one that can't be bypassed. Email confirmation is on, so a made-up Penn address can't get in.

**Profiles** are made automatically at sign-up (`handle_new_user`), with the name and username from the sign-up form.

**Usernames** (`20261201000014_usernames.sql`). You sign up with your Penn email but pick a username, and friends find you by it. Usernames are lowercase, 3 to 20 letters, numbers, `_` or `.`, and unique. `username_available()` works before logging in, so the sign-up form checks as you type. If a username is taken between the check and sign-up, the account is still created and the app asks for a new one (`ChooseUsername`).

**Log in with a username or email** (`20261201000016_username_login.sql`). Supabase logs in by email only, so `email_for_login(username, password)` returns the email for a username, but only when the password is right. That way nobody can find someone's Penn email from their username. After 10 wrong tries for a username in 15 minutes it answers "Too many attempts" (`login_attempts`, which the app can't read).

**6-digit codes instead of links.** Sign-up and password reset send a 6-digit code (Penn's Outlook scanner opens links before the student does, which used them up). The app's code box takes exactly 6 digits.

**Deleting your account** (`delete_my_account`, `20261201000013_profile_settings.sql`) removes the login. Profile, sessions, friendships, messages and plans go with it, and the app deletes your photos and shared timelapses first.

### Email sending (Brevo)

Supabase's own email sender only reaches people on the Supabase team, so emails go through **[Brevo](https://www.brevo.com)** (free, about 300 a day). Set up Dec 2026; the Brevo login and SMTP key are kept out of the repo.

| Where | What's set |
|---|---|
| Brevo → Senders | A verified Gmail sender named `Dormant`. Not a `@upenn.edu` sender: Penn's DMARC rules don't allow Brevo to send as Penn. |
| Brevo → SMTP & API | An SMTP key named `Supabase` |
| Supabase → Authentication → Emails → SMTP | Custom SMTP on: `smtp-relay.brevo.com`, port `587`, Brevo login + SMTP key, sender `Dormant` |
| Supabase → Authentication → Rate Limits | 100 emails an hour |
| Supabase → Sign In / Providers → Email | Confirm email on, OTP length **6**, expiry 3600 s. Newer projects default to 8 digits, which the app can't take. |
| Supabase → Emails → Templates | Confirm signup: `supabase/templates/confirmation.html`. Reset Password: `supabase/templates/recovery.html`. |

Only an Owner or Administrator of the Supabase organization can change SMTP settings. When emails go missing, Supabase → Logs → Auth shows SMTP errors and Brevo → Transactional → Logs shows what was sent.

---

## Security

- **Row Level Security is on for every table** (`20261130000002_security.sql` and each later migration). A request with no matching policy sees and changes nothing.
- **Grants** (`20261201000004_grants.sql` and later) say which columns the app may write at all. For example, it can't write `started_at`, `ended_at`, `paused_at` or `paused_seconds` on a session, so study time can't be faked. Those change only through database functions that use the server's clock.
- `are_friends(a, b)` is the helper most policies use.
- Every function has a fixed `search_path`. `spot_status` runs with the caller's permissions (`20261201000011_spot_status_invoker.sql`), which cleared the Security Advisor's only error. `pgcrypto` lives in `extensions`, and no storage bucket allows listing.
- Expected Advisor leftovers: "RLS enabled, no policy" on `login_attempts` (on purpose) and "leaked password protection" (Pro plan only).

---

## Study spots

**`spots`** (`20261130000001_tables.sql`, `20261201000008_spots.sql`, `20261203000039_more_spots.sql`) holds every spot's name, short name, photo, address, location, hours and features (`wifi`, `outlets`, `open_seating`, `group_rooms`, `quiet`).

There are **17 public spots**: Amy Gutmann Hall, ARB, Biotech Commons, Fisher Fine Arts Library, the Harnwell, Harrison and Rodin Rooftops, Hill's Study, Closed and Open Lounges, Huntsman, the Singh Center, Stommons (the Starbucks under 1920 Commons), Tangen, Towne, and Van Pelt's Moelis Reading Room and Basement. Some hours are best guesses from Penn's pages; those lines are marked `-- check` in `20261203000039_more_spots.sql`.

**Photos** are in the public `spot-photos` bucket. `image_url` holds the file name and the app builds the link. On Dec 3 the four largest were shrunk to 1200 px JPEGs (Tangen's was a 4.7 MB PNG). The originals are kept outside the repo.

**Hours by day** (`20261201000018_weekly_hours.sql`). `opens_at` / `closes_at` are a spot's usual hours, and null for both means open 24 hours. `weekly_hours` lists only the days that differ, for example `{"sat": ["10:00", "18:00"], "sun": null}` for 10 AM to 6 PM Saturdays and closed Sundays. Closing after midnight works. `spot_is_open()` follows each day's hours, including spots still open from the night before. A day can also have several openings, for places that close between meals: `{"mon": [["07:00", "14:00"], ["17:00", "21:30"]]}` (`20261209000101_hours_with_breaks.sql`, Hill Dining Hall uses it). Pitch review's hours editor can add them ("Closes for a break? Add hours").

**"N studying here"** (`spot_status`, `studying_count`). The count at every spot, for everyone, comes from a locked-down function that returns only a number, never who. Paused sessions aren't counted.

**Spots in one building** (`spots.building`). Hill's three lounges share a building, and so do Van Pelt's two spots. When Lock in's nearest spot shares a building with others, the app asks "Where in Hill?".

**Personal spots and pitches** (`20261203000040_personal_spots_and_dorms.sql`).
- `add_my_spot()` adds a spot only you see in your lists (`created_by` = you, at most 10). It goes where you are, on its own, never inside a nearby building (`20261204000060_spots_where_you_are_and_pitch_review.sql`; before that, adding one from "Where in Van Pelt?" copied Van Pelt's address, hours, photo and location). `building_name` is still accepted from older apps and ignored.
- `place_my_spot()` moves one of your own spots to where you are. The app calls it when you lock in at one of yours that has no location yet, and from the spot's page ("Move it to where I am").
- Your friends can read your personal spots, so "Studying at …" and plans still make sense to them. Nobody else can.
- If you tick "pitch it", a row goes into `spot_pitches`, which only you and the developers can read.
- **Developers review pitches in the app** (Profile → Spot pitches, `20261204000060`). `spot_pitches_to_review()` lists the pending ones. `approve_spot_pitch()` puts the pitched spot itself on everyone's list (`created_by` = null) with the name, photo, hours, address, location, features and building given, so the pitcher's sessions and plans stay with it. `decline_spot_pitch()` leaves it theirs. `spot_pitches.status` is pending, approved or declined, with `reviewed_at` / `reviewed_by`. Developers (`am_developer()`) can upload to the `spot-photos` bucket.
- Names are unique among public spots, and among each person's own spots.
- `remove_my_spot()` takes one of your own spots (not your dorm) off your list. It deletes it if nothing points to it; with past sessions, plans or a pitch it's archived instead, so those keep working. Adding one with the same name brings it back, and archived ones don't count toward the 10 (`20261204000052_hill_atrium_remove_spots_carol_friends.sql`).

**Your dorm** (same migration). `college_houses` lists the 13 college houses (8 first-year). `set_my_dorm(house)` makes or moves a personal "My dorm · Hill" spot at that house, using the `dorm.jpg` photo; clearing your dorm archives the spot. Where you live is stored only on that spot, which only you and your friends can read, and not on your profile, which every logged-in user can read.

---

## Study sessions

**`study_sessions`**: who, which spot, when it started and ended, pauses, mode, topics and timelapse. A unique index allows **one running session per person**.

**Starting, pausing, ending** are database functions that use the server's clock: `pause_session`, `resume_session`, `end_session`, `skip_break`, `move_session`. A session's length is `ended_at − started_at − paused_seconds`.

**Focus mode** (`20261201000007_session_mode.sql`, `20261201000010`). `mode` is `open` or `focus` (Pomodoro). Focus and break lengths come from your profile (25 / 5 unless you change them) and are copied onto each session when it starts, so changing the setting mid-session doesn't move the countdown. `skip_break` ends a break early by moving `started_at`. The server works out how much break is left, so skipping can't add study time.

**Moving a session** (`move_session`, `20261202000023`). It changes the spot of your running session; the timer keeps going.

**Forgotten sessions.** A session running over 12 hours counts as forgotten. Counts and "studying now" ignore it, and `end_my_stale_sessions()` ends it, capped at 12 hours. As of Dec 3 the app calls it only when it actually finds a forgotten session, or when starting a session runs into one, rather than on every load.

**Pause while away** (`20261203000027_pause_while_away.sql`). While a timelapse records, leaving Dormant pauses your session, because the camera can't record in the background. Phones freeze a website the moment you leave, so the app remembers when you left and, when you're back, `pause_while_away()` counts that time as paused. It can only take study time away, never add it.

**Topics** (`20261201000020_topics.sql`, `20261201000021_multiple_topics.sql`, `20261203000025_no_orange.sql`). Topics are your own reusable labels ("CIS 1200", "Lunch"), each with a color, up to 5 per session through `session_topics`. `set_session_topics()` checks that the session and topics are yours and keeps "recently used" order. Friends see a session's topics when they can see the session.

**Who sees where you study** (`profiles.share_studying`, `20261201000013`). If you set it to "Only me", friends can't see your running session. Your finished sessions still show in their activity, and spot counts still include you.

---

## Stats

All of these are Postgres functions, so the app gets totals instead of downloading every session. Hours come rounded to 4 decimals so the app can show "2h 54m" (`20261203000029`, `…031`, `…032`).

| Function | Gives |
|---|---|
| `get_home_stats()` | Day streak and hours this week (Home) |
| `get_hours('week')` | This week's total, change vs completed hours by this time last week (`null` when that total was zero), one bar per day |
| `get_month_summary()` | This month: total, change vs last month, hours per day, top spot per day, hours per spot |
| `get_all_time_summary()` | Total hours, sessions, longest streak, longest and average session, favorite spot |
| `get_topic_hours(range)` | Hours per topic for week / month / all. A session with several topics is split equally between them (since Dec 4, `20261204000053_split_topic_hours.sql`), so the topics add up to the time studied |
| `get_leaderboard()` | You and your friends, hours this week, most first |

**Friends' stats** (`20261203000024_friend_profiles.sql`). The stats functions take an optional `who`, which must be you or a friend (`stats_person`), so a friend's profile shows their own Week / Month / All time.

---

## Friends

**`friendships`** holds a pending or accepted pair. Through `api.ts` you can search by username, send a request (which accepts instead if they already sent you one), accept, decline, cancel, and unfriend.

**Developers are everyone's friends** (`20261201000019_dev_friends.sql`). New accounts are automatically friends with every username in `auto_friend_usernames` (sophie, kevin, ryan, and since Dec 4 carolli, who was also made friends with everyone already signed up). A missing username is skipped and never blocks a sign-up.

**Team badge** (`20261203000036_developers.sql`, `20261203000037_team_roles.sql`). `profiles.is_developer` and `team_role` (developer, designer, or developer & designer) show a badge by the team's names. They can't be changed from the app; they're set in the SQL editor.

**Mutual friends** (`get_mutual_friends`, `20261203000030`). This lists which of your friends also know this person, and never shows anyone new.

**People at Penn** (`people_to_add(page_offset, page_size)`, `20261204000064`). This lists everyone you have no friendship or request with, most mutual friends first, then by name. Each row has `mutuals` and the first two `mutual_names`, and the result includes the `total`. It runs as the definer, and like mutual friends it only reveals friendships with your own friends. Pages are capped at 100.

**Who's at a plan** (`plan_presence(plan_id)`, `20261204000067`). For the plan's own people (`can_see_plan`), this returns who from the plan (Going or Maybe; the host is always Going) has a running session at the plan's place right now (its spot, or another room of its building), with minutes and whether they're paused. It runs as the definer, because the `study_sessions` rules hide a running session from you if its owner doesn't share where they study or isn't your friend. That hid a host sitting at their own plan. It only answers from 2 hours before the plan starts until it ends, so where people are at other times stays private.

**Tag claims** (`my_notifications`, `20261204000067`). A tag is `counted` ("In your hours too") only when your overlapping session is in the same place. If your overlapping session is somewhere else, the claim is `elsewhere`, with no "Add hours" (`join_tagged_session` refuses overlaps anyway). Before, any overlap at all counted, even a few minutes somewhere else.

**Invite links and QR codes** open the website's Add friend page for that person (`getPerson`).

---

## Study plans

**The app no longer has study plans** (taken out Dec 9, 2026: 7 plans were made the week before). The tables, functions and triggers below are still in the database, unused, and old invites stay in chats as `plan` messages, which the app shows as plain lines.

`20261202000022_study_plans.sql`, `20261202000023`, `20261203000026`.

- **`plans`, `plan_guests`, `plan_notes`.** A host picks a spot, a time, a topic and friends. Friends answer Going, Maybe or Can't. Everyone on the plan can leave short notes.
- **`create_plan()`** checks that everyone invited is your friend. You can see a plan if you host it or were invited.
- **`invite_to_plan()`.** The host, or anyone going or maybe, can invite more of their own friends, even while the plan is happening.
- **`reschedule_plan()`.** The host moves the time, and everyone is asked again (`moved_from` shows "was Thu 8 PM").
- **Renaming and moving** (`20261204000061_flexible_plans.sql`). The host renames a plan any time (a plain update of `title`). `move_plan()` changes the spot until the plan starts; answers stay, and `moved_from_spot` keeps the old spot's short name (text, not a link: a second link to `spots` would make the app's `spot:spots(*)` lookups ambiguous).
- **The time is a suggestion.** Sessions up to 2 hours before or after a plan (was 1) count in its recap and tag plan mates, so starting early or staying late still counts.
- **"Same time next week"** (`repeat_plan`). Plan cards also show "usually quiet at 8 PM" (`spot_usual_count`).
- **Recap** (`get_plan_recap`). Afterwards it adds up the time each person studied there, counting each session only inside the window from 2 hours before the plan to 2 hours after (a 13-hour day that touched it counts the window, not 13 hours). The app says "studied around the plan", not "together".

---

## Groups

`20261205000068_groups.sql` (Dec 5).

- **`groups`, `group_members`, `group_messages`, `group_reads`.** A group has a name (required, 1–40 characters) and an owner. `group_members.status` is `invited` or `member`.
- **Invites have to be accepted** (`respond_to_group`). Joining shares your hours and sessions with everyone in the group, some of whom may not be your friends. Invitees see only the group's name and who's in it.
- **Anyone in a group** invites their own friends (`invite_to_group`) and renames it (`rename_group`). The owner removes people; whoever sent an invite can take it back (`remove_from_group`). Anyone can `leave_group`. A trigger (`group_member_gone`) deletes a group with nobody left and hands ownership to the longest-standing member when the owner goes. At most 50 people per group, 30 groups owned per person.
- **What members see** comes from definer functions, not from `study_sessions`' rules, which still show only your own and your friends' sessions (so friends studying, activity and timelapses are unchanged):
  - `group_leaderboard(group_id, period)`: hours and session counts for `week`, `month` or `all`.
  - `group_history(group_id, before_at, max_rows)`: everyone's finished sessions, newest first. `can_watch` is true only for yours and friends': timelapses stay friends-only.
  - `group_studying(group_id)`: who's studying now, only for people who share where they study, not on a break.
  - Personal spots (dorms, spots added for yourself) show as "Their own spot" to members who aren't the owner's friends (`group_spot_name`).
- **Group chat.** Members read and write `group_messages` (text, GIF; `plan` cards and `event` lines like "Ryan joined" come from the database). `unsend_group_message()`. No "delete for me" in groups. Typing goes over `group-typing:<group id>`, for members only. `my_groups()` lists your groups and invites with members, the last message and unread count.
- **Group plans** (`plans.group_id`). `create_plan(…, group_id)` lets you invite anyone in the group, friends or not; `invite_to_plan` allows them too. The invite is one card in the group chat (`group_plan_card`, also when the host moves the time), not a DM to each: `send_plan_card` skips group members. Joining a group invites you to its plans that haven't ended. "Same time next week" keeps the group.
- **Notifications:** `my_notifications()` gained `group_invite` (body = the group's name, id = `g:` + its id).
- **Live:** `group_messages` and `group_members` are in the Realtime publication.

`20261205000069_group_links_and_life.sql` (Dec 5; `…070` fixes sharing a timelapse into a group chat):

- **Invite links.** `group_link(group_id)` hands out the group's code (made the first time) to people who can invite; the code column isn't readable directly (`groups` is granted column by column). `reset_group_link` (owner). `group_by_code(code)` is what `/join/<code>` shows; `join_group_by_code(code)` joins straight away when `groups.join_mode = 'open'` (or you were invited anyway), otherwise adds you as `group_members.status = 'requested'`. `answer_join_request(group_id, user_id, accept)`. Asking someone who requested in `invite_to_group` lets them in.
- **Who can invite:** `can_invite_to_group(g)`: a member, and the owner when `groups.owner_only_invites`. Invites, the link and letting people in all check it.
- **Owner:** `update_group_settings(group_id, join_mode, owner_only_invites)`, `transfer_group(group_id, user_id)`, `delete_group(group_id)` (plans stay, without the group).
- **Group photo:** `groups.photo_url`, the public `group-photos` bucket at `<group id>/<timestamp>.jpg`, which members can write (`can_edit_group_folder`), and `set_group_photo(group_id, url)` (must be in the group's folder; null removes it).
- **Chat:** `group_messages.reply_to_id` (same group: `group_message_in`), `group_message_reactions` (one per person per message; members only; in Realtime), `group_reads` readable by members ("Seen by"). New kinds: `post` (`share_post_to_groups(session_id, group_ids)`, your own posted timelapse, once per chat), `activity` and `recap` (with no sender). Embedding the sender needs the hint `profiles!group_messages_sender_id_fkey`, because the reactions table also links messages to people; the reply embed uses `group_messages!reply_to_id`.
- **Watching a shared timelapse:** `can_watch_session` (yours, a friend's, or shared into one of your groups), a storage policy for those files (`can_watch_group_timelapse_file`), and `shared_timelapse(session_id)` for the card and the player. Taking a timelapse off the feed takes its group cards out too.
- **Activity lines** (trigger `group_session_activity` on `study_sessions`): "locked in at <spot>" when a session starts (only with "Who sees where I study" on; a spot someone added for themselves isn't named), "finished 2h 10m" for sessions of 10+ minutes (a shorter one takes its "locked in" back). `group_members.mute_activity` (`mute_group_activity`) hides them for one person. They don't count as unread.
- **Live for everyone in the group:** the same trigger, and one on `group_reads`, call `realtime.send` on the private topic `group-live:<group id>` (events `session` and `read`). Only members can hear it (`can_hear_group_topic`, which also covers typing).
- **Weekly recap:** `post_weekly_recaps()`, run by pg_cron (`group-weekly-recaps`, Mondays 13:00 UTC), posts once a week in groups of 2+ that studied: total, the winner with 👑, the biggest riser (+30 min or more) and the streak. `group_streak(group_id)` gives the streak for the page.
- **Group plans tag the group:** `tag_plan_mates` also tags people in the plan's group who aren't friends. The tagged-timelapse DM card (`send_post_cards`) goes to friends only, since others can't open the post.
- **People at Penn and profiles:** `people_to_add` puts people in your groups first (`group_names`). `shared_groups(user_id)`.
- **Notifications:** `group_request` for the owner (id `q:<group>:<user>`).
- **`my_groups()`** adds the photo, settings, `can_invite`, `mute_activity`, requests (`asked_at`) and each person's friendship with you (`friend`: friends, sent, received, none).

---

## Timelapses and the feed

**Recording** happens entirely in the browser. Photos go to the browser's IndexedDB and never leave the device unless shared.

**Sharing** (`20261201000015_timelapse_sharing.sql`, `20261203000038_timelapse_video.sql`).
- Shared timelapses go to the **private** `timelapses` bucket at `<user_id>/<session_id>/…`. Newer ones are a video, with `0001.jpg` kept as the cover.
- Only you and your accepted friends can open them (`can_see_timelapse`), through signed links that last an hour.
- `study_sessions.timelapse_frames` is null when a timelapse isn't shared. Deleting a session or your account deletes its files.

**Moving a running timelapse between your devices** (`20261204000057_timelapse_handoff.sql`). Your devices talk over a private Realtime broadcast channel, `timelapse:<your id>`, which only you can join. Nothing is stored in it. The device giving up the timelapse uploads it as `<you>/<session>/handoff.mp4` in the `timelapses` bucket, using the existing storage rules, and the device taking over deletes it once the frames are in.

The same channel also carries Realtime presence (`20261204000062_timelapse_handoff_presence.sql`): each device tracks `{ device, name, sessionId, recording }`, so the other always knows who is recording. Both policies on `realtime.messages` allow the `broadcast` and `presence` extensions, on your own topic only.

**The feed** (`20261203000028_feed.sql`). Every finished session with a timelapse posts automatically to your friends' feed, at the bottom of Home. Taking it down removes the post. `post_comments` holds comments: you can comment on posts you can see and delete your own comments, and the poster can delete any comment on their post.

**Likes, replies and reactions** (`…046`, `…047`, `…048`):
- `post_comments.parent_id` and `reply_to_id` hold replies. Threads are one level deep: a trigger puts a reply under the top-level comment.
- `comment_likes` holds one heart per person per comment.
- `post_reactions` holds emojis on a post, Slack-style: several per person, one of each emoji, up to 20.
- Both follow the post's visibility.
- Both have their own `id` primary key on purpose. A primary key made only of foreign keys to two tables makes PostgREST treat the table as a many-to-many link, which made `profile:profiles(...)` on sessions and comments ambiguous and broke them for about half an hour on Dec 4.

**Notifications:**
- `my_notifications()` returns comments, replies, comment likes, reactions and friend requests in one list.
- Friend requests come as three kinds: a request to you, one you accepted, and yours being accepted. They use `friendships.accepted_at`, set by a trigger from Dec 4; older friendships don't have it.
- `mark_notifications_read()` marks everything read when you open the bell. One-by-one read marks (`…049`) were tried and removed in `…050`.

**Comment notifications** (`20261204000045_comment_notifications.sql`, the first version). `my_comment_notifications()` returns the newest comments on your posts, plus comments after yours on other posts, but never your own. Each is marked unread if it's newer than your `comment_reads.read_at`, which `mark_comments_read()` sets when you open the Friends tab. The function runs with your access, so you only hear about posts you can see. The bucket limit for timelapse videos went up to 50 MB on Dec 4 (`…044`), for the sharper videos.

**Studying together** (`20261204000055_studying_together.sql`, `…056`).
- `session_mates` holds the friends tagged on a session. `set_session_mates()` replaces the list (friends only, at most 10). The owner can untag anyone, and anyone can untag themselves.
- **Both ways:** tagging a friend who has a session at the same time also tags you on theirs. These mirror rows point to the original with `mirror_of`, so untagging removes both. A friend who locks in after you tagged them picks it up when their session starts. Both only happen when their session is in the same place (same spot or building) as well as at the same time (since Dec 5).
- **Plans tag by themselves:** when a session starts or ends, everyone on a plan with you (going or maybe, within 2 hours either side of it) is tagged if they're your friend and **both sessions are at the plan's place** (its spot, or another room in its building) at the same time (`20261204000066_no_guessing.sql`). Before Dec 5 the two only had to be in the same building as each other, so two people in their own Hill dorm rooms got tagged after skipping a Van Pelt plan.
- **Hours stay with your own timer.** A tag never adds time by itself. A friend who was tagged but didn't lock in can choose to add the session to their own hours with `join_tagged_session()`. It copies the session's spot, times and pauses onto a new finished session of theirs. That only works once the session has ended, within 7 days, and if they had no session of their own at that time, so nobody counts twice.
- **Tagged posts in DMs** (`20261204000058`): when a timelapse you're tagged in is posted, the database adds a `post` message (with `session_id`) from its owner to you, once per post and person (`messages_one_post_card`). Tagging on a posted session sends it right away. Removing the tag, or taking the timelapse off the feed, deletes the card. The app can't send these itself.
- **Posting failures** (`20261204000065_timelapse_post_failures.sql`): the app adds a row when a timelapse doesn't post (steps that failed, photos, browser, storage used and quota, online). People can add their own rows but can't read any. Read them in the SQL editor: `select * from timelapse_post_failures order by created_at desc`.
- **Captions** (`20261204000063_timelapse_captions.sql`): `study_sessions.caption`, 1–300 characters or null. Only the owner can update it (column grant plus the own-rows update policy). It's separate from the private `notes`.
- **Notifications:** `my_notifications()` gained the `tagged` kind, plus `minutes` and `claim` columns (`running`, `can_add`, `counted`). It also gained `joined` for team accounts (`is_developer`): every account created after theirs. Auto-friendships with the team start out accepted, so before this the team heard nothing about new sign-ups.

---

## Messages

`20261203000033_messages.sql`, `20261203000034_unsend_and_typing.sql`, `20261203000035_seen.sql`.

- **One-to-one chats between friends.** A message is text, a GIF (GIPHY links only), a plan card, or a tagged-post card (`post`).
- **Plan cards** are never sent by the app. The database adds one to the chat whenever someone is invited or asked again, so an invite shows up exactly once.
- **Only the two people in a chat can read it**, and Realtime uses the same rule.
- **Swear words are starred out** when a message is sent and again when it's shown (`src/lib/censor.ts`).
- **Unsend** erases a message's words or GIF and leaves "You unsent a message". **Delete for me** hides a message just for you; the row is removed once both people have deleted it.
- **Typing…** goes over a private Realtime channel per chat that only the two friends can join. Nothing is stored.
- **Seen.** `message_reads` keeps each person's read marker, and the friend it's about can see it. `my_conversations()` lists chats with unread counts.

---

## Live updates

`20261201000017_live_updates.sql`, `src/lib/live.ts`.

- **Sessions:** `study_sessions` is in the `supabase_realtime` publication. RLS applies, so you hear about your own and your friends' sessions only, and not a hidden friend's running one.
- **Spot counts:** a trigger (`announce_spot_change`) broadcasts "the count at this spot changed" on the public `spot-counts` channel. It carries only the spot id. If the broadcast fails, the session still saves.
- **Messages:** inserts and updates on `messages`, plus read markers for "Seen".
- **Notifications:** inserts on `post_comments` and `comment_likes`, and every change on `post_reactions` and `friendships`. The tab bar listens all the time, so the count on Friends updates on any tab (`onLiveNotifications`).
- **On the app side,** changes close together cause one reload. Screens refresh when you come back to the tab and every minute while visible. As of Dec 3, screens you can't see wait and reload once when you return to them.

---

## Performance (Dec 3)

Database queries are fast: most stats functions take 3 to 16 ms (`pg_stat_statements`). Speed work happened in the app instead:

- **Fewer round trips.** Checking for a running session is one request instead of two, and starting a session no longer runs a cleanup first.
- **Shared requests.** When several screens ask for the same thing at once (your profile, friends studying, the leaderboard, spots), they share one request.
- **Remembered pages.** Pages you've opened before show their last data straight away while they refresh (`useApi`'s `remember` option). This memory is cleared when the account changes.
- **No background reloading.** Hidden screens don't reload on live updates.
- **Smaller spot photos** (see Study spots).
