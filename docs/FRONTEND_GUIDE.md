# Frontend: what's built

Dormant is a **website**: Expo (React Native Web) with Expo Router and TypeScript, hosted on Vercel at [trydormant.vercel.app](https://trydormant.vercel.app). There's no App Store app. It's designed phone-first, and on phones people add it to their home screen, where it opens full screen like an app. On a wide screen (960 px and up) it lays out in two columns.

Design: [Figma: Spark Final Project](https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project). The code in `src/` has moved past the Figma file in many places.

**How it's organized:** screens live in `src/app/` (one file per route), shared pieces in `src/components/`, and logic in `src/lib/`. Screens never talk to the database; they call functions in `src/lib/api.ts` (see [Backend: what's built](BACKEND_TASKS.md)).

---

## Look and feel

- **Colors** (`src/constants/theme.ts`): a cream background (`#F3EFE5`) with pure white cards, forest green (`#183C30`) for text and buttons, and sage (`#536F40`) for accents. There's a dark mode ("lamp light", a near-black green) that follows the system or a Profile setting.
- **Type:** Figtree throughout, in regular, medium, semibold and bold. Big numbers (stats, timers) are plain bold, and live timers use same-width digits so they don't wiggle. No all-caps text anywhere. The Dormant wordmark uses its own font, preloaded in `public/index.html`.
- **Icons:** Ionicons in their iOS styles, plus a few drawn ones (a chair and a plus-in-a-square) in `Icon.tsx`. The app ships only the icons it uses: a 25 KB font instead of the full 380 KB one (`src/components/Ionicons.tsx`). After using a new icon, run `python3 scripts/make_icon_font.py`; until then TypeScript flags the name.
- **Liquid glass** (`Glass.tsx`): used for the tab bar, round buttons, the running-session bar and switches. It blurs and saturates the page behind it, bends it slightly in Chrome, and adds a tint and bright edges.
- **Motion:**
  - `Squishy` makes buttons squash when pressed and spring back. Glass buttons use `<Squishy glass>` instead, like iOS's liquid glass: they swell under your finger (about 10% for round ones, a few points for wide ones), light up where you touch, lean and stretch toward a drag like jelly, and wobble back when let go.
  - The tab bar's highlight follows your finger and snaps to a tab (`TabBar.tsx`). Each tab has its name under the icon, like BeReal.
  - Sheets slide up from the bottom (`BottomSheet`).
  - Messages slides like an iOS push, using the browser's View Transitions (`src/lib/slide.ts`, `src/constants/interactions.css`).
  - With Reduce Motion on, the Messages slide is skipped.
  - The old screen stays frozen until the new one is drawn, so that wait has to be short. Waits use timers, not `requestAnimationFrame`: browsers hold animation frames during a View Transition, and a frame-based wait froze going back for ~4 s. The bell and Messages buttons load their screens' code while you're on Home (`warmScreen`), so the first tap doesn't wait for a download.
- **Feels like an app:** no text selection, no pinch zoom, no blue focus rings, squircle corners, and a cream boot screen.

---

## Screens

### Logging in (`src/app/(auth)/`)
- **Sign up** is one form: name, Penn email, username (checked as you type) and password. Then **verify** with a 6-digit code, with a Resend button that waits 60 seconds.
- **Log in** takes a Penn email or a username. "Forgot password" leads to a code, then a new password.
- Older accounts without a username are asked to choose one right after logging in (`ChooseUsername`).

### Home (`src/app/(tabs)/index.tsx`)
- **Greeting** that follows sunrise and sunset where you are (`src/lib/daytime.ts`), with your photo.
- **Stats:** day streak and hours this week.
- **Lock in card** (`LockInCard.tsx`). It suggests a spot (the nearest one if location is allowed, or your default spot), lets you pick Open or Focus, and starts the session right there.
  - If the spot shares a building with others, it asks "Where in Hill?" (`BuildingSheet.tsx`), with your dorm first.
  - "Have a study spot that isn't here?" adds one just for you, where you are (never inside the building), and you can pitch it to the team (`AddSpotForm.tsx`). Spots you added have a trash button in both lists. Locking in at one of yours with no location gives it yours.
  - Developers review pitches at Profile → Spot pitches (`src/app/spot-pitches.tsx`): photo (shrunk to 1200 px, `lib/spotPhoto.ts`), name, about, address, location, building, hours for each day and features, then "Add for everyone" or Decline.
- **While a session runs,** a Locked in card replaces Lock in, with pause and resume.
- **Campus spots** in a sideways row with "N studying" and distance. **Friends studying now.** Paused sessions don't count as studying anywhere (counts, Working now, Friends tab, profiles). On a plan's page they show "On a break".
- **Messages button** with an unread count.
- **Feed:** friends' timelapses, which autoplay, with comments and reactions.
  - **Captions** (optional, up to 300 characters; `src/components/feed/Caption.tsx`): your own post has "Add a caption" under the video, and tapping a caption changes or removes it. The recap and the session page have a caption box under the timelapse. Saving is separate from posting, so it can be added any time. Friends see it in the feed, on the post's page and on the tagged card in their DMs.
  - **Reactions** work like Slack's (`src/components/feed/Reactions.tsx`): each emoji is a chip with a count. Tap a chip to add or take back yours, hold one to see who reacted, and "😊+" picks any emoji (quick picks, or type one). Double tap the video for ❤️: like Instagram, a red heart (drawn, not the emoji) pops up right where you tapped, tilted a little, then floats up and fades (`Heart` in `PostCard.tsx`). Each double tap makes another. Tapping pauses: the picture dims a little and a round glass ▶ springs in; tapping again turns it into ⏸, which floats away (`PauseGlass` in `TimelapsePlayer.tsx`). A single tap waits 280 ms to be sure it isn't a double tap. You can add several different emojis, up to 20 on one post. There's no "who reacted" line under the chips (like Slack and Discord); your own show with your real photo and id straight away, so they group with the saved ones.
  - **Videos load ahead:** each one starts loading about a screen before it scrolls in and stays loaded (paused) until it's about a screen away again (`FeedTimelapse.tsx`, `NEAR`), so it's ready when you reach it or scroll back. Not further: clips are several MB, and phones only play so many videos at once. Signed links to covers and videos are kept and reused while they have 15+ minutes left (`signTimelapseLinks` in `api.ts`). Signing again gives a new address, so every return to Home used to download every cover and restart every video. Coming back to Home always refreshes the running session, unread chats and your photo; the feed, stats, spots and friends refresh at most every 30 s (`useRefreshOnReturn`'s `minGapMs`).
  - **Studying together:** a post shows "👥 with Shaurya & Ryan" under the name, or "with you" when you were tagged. Each name opens that person's profile.
  - **Comments** work like Instagram's (`CommentsSheet.tsx`): each comment has a heart with a like count, "♥ by Ryan" when the poster liked it, and Reply. Replies sit indented under their comment along a thread line, with "@Ryan" when they answer someone else, and threads longer than two fold up.

### Notifications (`src/app/notifications.tsx`)
- **The bell** sits on Home, left of Messages, with a red count of what's new (`NotificationsButton.tsx`). It slides the page in from the right, like Messages.
- **What's in it:** comments on your timelapses, replies to your comments, likes on your comments, reactions, comments after yours on friends' posts, friend requests (with Accept and Delete right in the row), and accepted requests (`NotificationRow.tsx`).
- **Tags:** "Sophie tagged you working together at Van Pelt". Once the timelapse is posted, it's also in your DMs with them, like Instagram. If you weren't timing yourself, the row has **Add hours** (the session counts for you too) and **Remove** (you weren't there). Otherwise it says "In your hours too" (you were timing yourself there too), "You were timing yourself somewhere else then" (no Add hours: those minutes are already yours, so they'd count twice), or that you can add it once they're done.
- **The team** (developers and designers) also sees "Maya joined Dormant" for every new account.
- **Loads itself:** the page loads and listens for notifications on its own too, so opening it from a link or reloading it works without the tab bar.
- **Read, like Instagram:** opening the page marks everything read. The ones that were new sit under "New" while you're there.
- **Tapping one:**
  - A post notification slides in the post's own page (`src/app/post/[id].tsx`), with the video, reactions and comments, scrolled to the comment and tinted for a moment.
  - A friend notification opens their profile.
- **Live:** the tab bar listens all the time, so the count updates on any tab (`src/lib/notifications.ts`).

### Explore (`src/app/(tabs)/explore.tsx`)
- Search and filter chips (Open now, Quiet, Outlets, Group rooms) that filter instantly.
- Spots are closest first when location is allowed, and counts update live.

### Spot page (`src/app/spot/[id].tsx`)
- Photo, about, features, today's hours (tap for the whole week), address and map, and how many are studying there.
- Lock in from here.

### Study session (`src/app/session.tsx`)
- **The timer:** Open mode counts up. Focus mode shows the current block or break, with a "Skip break" button.
- **While it runs:**
  - Pause, resume and End.
  - Tap the spot to move the session somewhere else.
  - Pick topics.
  - **Who you're working with** (`WorkingWith.tsx`): tag friends, with or without a plan. Friends studying at the same spot (matched by spot id, not name: every dorm is called "My dorm · …") are listed first. The card is also on the recap and on each session's page, so you can tag people afterwards.
  - See who else is here and which friends are working ("Shaurya and 3 others are working", which opens into a list that scrolls past six).
- **Focus alerts:** a chime, plus a notification if you're in another tab, when a block or break ends.
- **In the browser tab:** the title shows your timer ("⏱ 1h 24m · Van Pelt").
- **Timelapse:** see [Timelapse](#timelapse) below.
- **After ending:** a recap with the timelapse and notes.

### Sessions (`src/app/(tabs)/sessions.tsx`)
- **Views:** Week (a bar per day, change vs this time last week), Month (a calendar heat map; tap a day for its sessions) and All time (totals, longest streak, favorite spot).
- **By topic:** hours per topic, in each topic's color.
- **Your sessions:** recent sessions, and the full history (`session-history.tsx`).
- **Each session's page** (`session-detail/[id].tsx`): edit notes and topics, share or unshare the timelapse, delete.

### Friends (`src/app/(tabs)/friends.tsx`)
- **Studying now, friend activity, and the week's leaderboard.** The leaderboard shows the top 5 on the tab and opens in full (`leaderboard.tsx`). #1 wears a crown.
  - **Friend activity** (`getFriendActivity`): one row per finished session. Two friends share a row ("bryan & Evan completed a study session") only when one tagged the other on sessions at the same time. Being at the same spot at the same time isn't enough, so nobody is guessed to have studied together A shared row gives each person's own time ("Ryan 3 hr · Carol 2 hr", or "2 hr each") and a Watch button for each timelapse ("Watch Ryan's", "Watch Carol's"). Before Dec 5 it merged anyone at the same spot, and showed only the first person's time and timelapse.
- **Plans** (`src/components/plans/`):
  - A week strip, and new plans with time wheels that start at the next 15 minutes.
  - Inviting, "Going / Maybe / Can't", notes, and rescheduling.
  - "Same time next week", and a recap afterwards (`plan/[id].tsx`, `plan-recap/[id].tsx`).
  - The host renames a plan (tap its title) any time, and changes its spot ("Change spot") until it starts.
  - The time is a suggestion: from 2 hours before, the plan page and the Friends tab offer "Start early". "Happening now" and "Studying" show only for people whose timer is running there; a host who hasn't started says "Host · not here yet", and a plan nobody's started says "Plan time · nobody's started yet". Who's there comes from `plan_presence`, not from friends' sessions, so it includes people who don't share where they study and guests who aren't your friends. Because their sessions don't arrive live, the page also reloads when a spot's count changes (and every minute).
- **Add friends** (`add-friends.tsx`): search by username, requests in and out, your QR code (`my-qr.tsx`) and invite link (`add-friend/[id].tsx`).
  - **People at Penn:** everyone on dormant is at Penn, so below your friends (folded to 5, "See all N") is everyone you could add, to scroll through like Instagram's suggestions. People you share the most friends with come first ("Friends with Bryan & Evan"), then by name, 30 at a time. The next page loads as you near the end. Tapping Add turns the button into Requested in place, and paging accounts for that, so nobody is skipped. The team (`amDeveloper`) doesn't see it: they're friends with everyone automatically, so it would always be empty.

### Groups (`src/app/group/[id].tsx`, `src/components/groups/`)
- **On Friends**, a Groups card under Plans: invites to answer (Join / Decline, "they'll see your hours and sessions"), then your groups, the latest chat first, with an unread dot. "New group" asks for a name (required) and which friends to invite (`GroupSheets.tsx`).
- **A group's page** is like a profile for the group: its picture (two people in it overlapping, like iMessage, `GroupAvatar.tsx`), its name (anyone in it taps to rename), Chat / Plan / Invite, who's studying now, a leaderboard for Week, Month or All time ("Together: 34h this week", "Group average"), its plans, everyone's sessions (History, with Show more; Watch only for yours and friends'), the people in it (the owner can remove people; you can take back invites you sent), and Leave group.
- **Invited but not in yet:** who invited you, Join / Decline, and who's in it. Everything else waits until you join. The bell also shows group invites with Join / Decline.
- **Group chats** (`src/app/messages/group/[id].tsx`) look like the one-to-one chat: both use `src/components/messages/ChatParts.tsx` (bubbles, tails, composer, time pills). Names show over people's messages, small lines say what happened ("Ryan joined", "Sophie named the group “bome”"), plan cards can be answered there, and several people can be typing. Hold your own message to unsend it for everyone. Messages lists group chats with the one-to-one chats, newest first; search finds groups too, and the pencil has "New group".
- **Plans for a group:** New plan's Who starts with your groups. Picking one invites everyone in it, friends or not, and the plan's card goes into the group chat. Picking friends who aren't in the group asks "Add Ryan to bome too?" (Add to bome / Just the plan); "Invite more" on a group's plan asks the same. A group's plan page links to the group ("For bome").
- **Invite link and QR code** (`GroupLinkCard.tsx`, `src/app/join/[code].tsx`), like WhatsApp group links. On the group's page (for people who can invite): Share, Copy, QR code, and Reset for the owner. My QR has a chip per group next to "You" with that group's code. The link opens `/join/<code>`: the group's photo and name, how many are in it, a few faces (your friends first), "Ryan and Carol are in it", and Join, or "Ask to join" when the owner lets people in one by one. People asking show on the group's page ("Asking to join": Let in / No) and in the owner's bell.
- **The group's photo:** tap the picture on its page (anyone in it), crop it in the same circle as your profile photo, or remove it. Without one, it's two of the people in it.
- **Streak:** "🔥 12-day streak" under the name: days in a row someone in it studied ("study today to keep it" until someone has).
- **Owner controls** (Settings and the ⋯ on someone): people with the link join straight away or ask first, "Only you can invite" (others stop seeing Invite and the link, and plans stop asking "Add Ryan to bome too?"), "Make Ryan the owner", Remove, and Delete group. Everyone can turn off "Study updates in the chat" for themselves.
- **Add friend** on people in the group who aren't your friends (Accept if they asked you). People at Penn lists people in your groups first ("In bome with you"), and profiles show the groups you share.
- **The chat:** hold a message (⋯ on desktop) for an emoji bar (one reaction each; tap yours again to take it back), Reply (a quote above your message), Copy and Unsend. "Seen by Ryan, Carol" (or "Seen by everyone") under your last message. "Send to a group" on your own timelapse posts puts a card in the chats you pick, and everyone in them can watch it (`GroupPostCard.tsx`; friends open the full post, others the player). Lines like "🟢 Ryan locked in at Van Pelt" and "✅ Carol finished 2h 10m", and Monday's recap card ("Last week: 41h together. Ryan won with 9h 20m 👑, Carol’s up 3h.").
- **Group invites in Messages** too, above the chats, with Join / Decline (joining opens the chat).
- **Live for everyone in the group** (`src/lib/groupLive.ts`): sessions starting and ending, and "Seen by", arrive over the group's own channel, not only for friends.

### A friend's profile (`src/app/person/[id].tsx`)
- Tap any friend's photo or name anywhere in the app to open it.
- It shows their own Week / Month / All time, hours by topic, mutual friends, and whether they're studying now.
- Their sessions are a feed, the same cards as your own Sessions feed: timelapses that play (with reactions and comments) and the sessions without one, newest first, with Show more (`FeedSection` with `userId`, `getFeed(…, userId)`).
- A Message button opens your chat with them.
- Someone who isn't your friend gets the Add friend page instead.

### Messages (`src/app/messages/`)
- **The list:** a strip of friends at the top, then your chats with unread dots.
- **A chat** looks like iMessage: bubbles with tails, GIFs from GIPHY, plan invite cards, cards for timelapses you were tagged in ("Alex tagged you in their timelapse": the cover, spot and who was there; tap to open the post, `TaggedPostCard.tsx`), "typing…", "Seen", unsend and delete-for-me.
- **The keyboard** stays up after you send.

### Profile (`src/app/profile.tsx`)
- **You:** photo (drag and zoom in a circle before saving), name and username.
- **Your stats.**
- **Settings:**
  - Focus and break length, and what Lock in suggests: the nearest spot, or one spot you always start on.
  - **Your own spots** have "Remove this spot" at the bottom of their page (`remove_my_spot`). Your dorm is changed on Profile instead.
  - **Dorm**: picking one adds "My dorm" as a spot. Its card says "Your own spot", or, when friends are studying in their own dorm in the same house, "Ryan's studying in Hill too" (since Dec 4).
  - Who sees where you study.
  - Appearance.
  - Focus alerts, timelapse on or off, and timelapse dimming.
- **Log out and delete account.**

### Elsewhere
- **Team badge:** Dormant's developers and designers have a badge by their names. Sophie's is ᝰ.
- **Add to Home Screen:** a one-time banner on phones explains how to put Dormant on the home screen (`AddToHomeScreen.tsx`).

---

## Timelapse

`src/components/timelapse/`, `src/lib/webCamera.ts`, `webRecorder.ts`, `webFrames.ts`, `video.ts`.

- **On by default.** Starting a session starts the front camera, unless you turned it off on Profile. The setting was switched on once for everyone on Dec 3.
- **Sideways cameras** (a laptop, a phone turned on its side) are recorded whole with black bars above and below, like Latent, instead of having their sides cropped off (`webRecorder.ts`). The preview shows them the same way. Portrait cameras still fill the frame.
- **Which camera:** with more than one (a Mac's own and an iPhone through Continuity Camera, or a webcam), the timer shows "Camera: … · Change". The pick is remembered on that device (`settings.cameraId`); if it's gone next time, the usual camera is used.
- **Camera access:** every lock in asks for the camera if the browser doesn't allow it yet (`startCamera('lock-in')`), so the timelapse records unless you say no. Only the browser can remember a yes for good. Chrome and Android do it themselves. iPhones ask on every visit unless you choose Allow (Safari's aA → Website Settings → Camera, or iPhone Settings → Apps → Safari → Camera for the home-screen app), so after asking, the timer shows that tip. If you say no, the red line under the switch tells you where to allow it.
- **Quality** (since Dec 4): photos are 720×960 and videos are encoded at 5 Mbps. They were 480×640 at 1.8 Mbps, which looked grainy.
- **Where photos go:** into the browser's storage (IndexedDB) while recording, and to the server only as the posted video. **Once a timelapse is posted, its photos are deleted from the phone** (up to 1,800 photos, about 180 MB each; before Dec 5 they stayed forever and could add up to gigabytes). Home also clears photos left over from timelapses that are already posted, once a visit (`freeUpPostedTimelapses` in `api.ts`). Ones that aren't posted, and other accounts' on a shared computer, are kept. The recap and the session page then play the posted video (`useTimelapse` in `src/lib/useLocalTimelapse.ts`), and use the same card to share or save it. The browser is asked to keep photos even when the phone runs low on space. If storage fills up, the camera stops and says why.
- **Full-screen view:** zooms out of the small preview like a FaceTime tile, with stop and pause buttons like the iPhone camera. Dimming options on phones and tablets: off, dim but keep the timer, or dim everything. Computers never dim (it only saves a phone's battery), so there's no dimming button or "Dims after 5 seconds" there.
- **"Are you sure?" boxes** (End, Delete, Remove, Log out…) are the app's own dialog (`src/components/ConfirmDialog.tsx`, `confirm()` in `src/lib/confirm.ts`), not the browser's confirm box. The browser's box froze the page (no photos while it was open) and, on iPhones, paused the camera, so End → Cancel left the timelapse stuck. Destructive actions are red; tapping outside or Escape cancels.
- **The camera picture restarts itself** if anything pauses it (a call, Siri, a system dialog, leaving the tab): `TimelapseCamera.tsx` plays it again on `pause`, focus, coming back to the tab, and the camera unmuting.
- **Leaving Dormant while recording** on a phone or tablet pauses your session, because they stop the camera in the background. **A computer keeps recording** in the background (you're working on it) and never pauses: photos are timed from a tiny worker while the tab is hidden, since Chrome slows a hidden tab's own timers to once a minute (`src/lib/ticker.ts`, `src/lib/device.ts`). A wake lock keeps the screen on while recording. Since Dec 3, profile links don't open while recording, so tapping a friend on the timer can't leave the screen and pause it (`src/lib/recording.ts`).
- **Phone ↔ Mac** (`src/lib/handoff.ts`): lock in and record on your phone, then open the timer on your Mac. The Mac shows what the phone is recording, live, with **Continue here**.
  - Back and forth as often as you like: each device also says over presence which session it's recording, so the other always offers **Continue here** (a camera icon until the first live picture). A phone that was locked rejoins as soon as it's opened (after 15+ s away), and Home's session card says "Your Mac is recording the timelapse" when the timer isn't open (`useRecordingElsewhere`). One shared channel per account serves both.
  - Only the device you locked in on starts its camera by itself (`dormant.lockedInHere`), so opening the timer on the other one right after doesn't start a second, separate timelapse.
  - Continuing starts the Mac's camera straight away, so there's no gap. The phone stops and turns its timelapse so far into a short video, and the Mac decodes it back into photos ahead of its own. It's one timelapse.
  - The phone then shows what the Mac is recording, and can take it back the same way.
  - If anything fails, the device that had the timelapse keeps it and carries on recording.
  - Ending the session on either device sends the recording one to the recap, which posts it. The other one goes to Sessions.
  - **Two tabs, or two browsers, on one computer:** each tab has its own id, and each browser keeps one (`dormant.deviceId`). Another tab of the same browser shares the photos, so it shows "Recording in your other tab" with the live picture and never starts its camera by itself (a Web Lock says a tab is recording: `holdRecording`). **Record here instead** just switches tabs, with nothing moved. Another browser on the same computer says "Recording on this computer" and moves it like the phone does. Home says which, too.
  - The live pictures (210×280, every second, still sent while a computer's tab is hidden) and the messages go over a private Realtime channel only you can join. The video goes through your own folder in storage and is deleted once it arrives.
- **Afterwards:**
  - Playback at 60 pictures a second, with blended frames.
  - Save it as a video. It isn't made twice (`videoToSave` in `api.ts`): while it's posting, Save waits for posting's video; once posted, Save downloads the posted one. Either way it's repacked as an ordinary MP4 (no re-encoding, `plainMp4` in `video.ts`). Only if neither works is it made from the photos. Saving right after ending went from two encodes at once (5.7 s on a Mac for 25 s of video) to one (3.2 s), and saving again takes 0.1 s.
  - It posts to friends automatically (it uploads as a video), and you can take it down.
- **Posting** (since Dec 4):
  - Clips are at most 30 seconds (1,800 pictures). Longer sessions keep every other picture each time they fill up.
  - The video uploads while it's still being made: it's a fragmented MP4, sent in 6 MB pieces with Supabase's resumable uploads (`src/lib/resumableUpload.ts`). A dropped connection carries on from where it stopped.
  - Photos are decoded straight to the video's size and handed to the encoder (the phone's hardware encoder when the browser offers it), with no canvas in between.
  - If a browser can't stream (no H.264 encoder), it makes the whole video and then uploads it, as before.
  - Posting carries on after you leave the recap. A pill above the tab bar shows "Posting timelapse 40%", or "Timelapse didn't post · Retry" (`PostingPill.tsx`, `src/lib/postingStatus.ts`).
  - **When it fails,** the message says what happened: the server refused it (with its code), it couldn't reach the server, or the phone is out of space. It no longer blames the connection for everything. Each step that failed is written to `timelapse_post_failures` with the photo count, browser, storage used and allowed, and whether it was online (`notePostingFailure`).

---

## How data loads

- **`useApi`** (`src/lib/useApi.ts`) loads data for a screen and keeps the old data on screen while it refreshes.
  - Pages you open again (a friend, a spot, a chat, Profile, the leaderboard, plans) start from what they showed last time, then refresh quietly (the `remember` option).
- **Pull to refresh** works on the four tabs, friends' profiles, Messages, plans and the leaderboard (`usePullToRefresh`).
- **Live updates** (`src/lib/live.ts`) keep "studying now", spot counts and messages current without refreshing. Screens you can't see wait and catch up once you're back.
- **The running session** is kept app-wide (`src/lib/currentSession.ts`). It drives the session bar and the tab title.
- **Kept on the device** (`src/lib/settings.ts`, `AsyncStorage`): appearance, alerts, timelapse settings, and whether location was already asked for.

---

## Running it

```bash
npm install
cp .env.example .env    # Supabase URL and anon key; EXPO_PUBLIC_GIPHY_API_KEY for GIFs
npm start               # the site in your browser, reloading as you save
npx tsc --noEmit        # typecheck
npx expo lint           # lint
npm run build           # production build into dist/ (what Vercel runs)
```

Pushing to `main` deploys to production on Vercel. Phones only allow the camera on `https`, so testing the timelapse on a phone needs a Vercel preview (`vercel`), not the laptop dev server.
