# Dormant

Dormant helps Penn students find a place to study, see which friends are there, and track time together. It runs in a browser (which can be added to a phone’s home screen) and as an iOS app, from the same code. Sign up with a Penn email address, including school subdomains such as `@seas.upenn.edu`. New accounts go through a short onboarding: profile photo, college house, and camera and location permissions.

[Open Dormant](https://trydormant.vercel.app) · [Spark Blue final project design](https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project)

## Using Dormant

- **Find a spot.** Explore campus study spots by location, hours, amenities, and how many people are studying there. Pitch new spots for everyone’s list.
- **Track a session.** Lock in with an open timer, or use Focus mode for timed work blocks and breaks. In the iOS app, “Break time” and “Back to it” arrive as notifications even with the phone locked. Tag topics and study partners, move between spots, and optionally record a camera timelapse.
- **Move between devices.** Start recording on your phone and continue on your laptop, or the other way around. While your other device has the timer open, the recording one uploads its photos as it goes, so **Continue here** only has to send the last few seconds. If the first device is closed or goes offline, the other one carries on from what it already received. It stays one timelapse.
- **Share a timelapse.** Recorded timelapses post to your friends’ feed. Add a caption and a song. The song’s part is as long as the timelapse, and you drag to choose where it starts. Send the post to friends in Dormant, or tap **Save & share** to open the share sheet (Instagram, Messages, Photos). Browsers without a share sheet download the file.
- **Study together.** Add friends by username or QR link, join groups, and coordinate in direct or group messages. Streaks, weekly recaps, and badges track how you’re doing.
- **Stay safe.** Report a person, post, comment, or message from its **⋯** menu (or by holding it), and block people. Blocked people can’t add or message you, and their comments and group messages are hidden. Profile → Blocked lists who you’ve blocked. The Dormant team reviews reports within 24 hours from Profile → Reports.
- **Review your hours.** Sessions shows daily bars for the week, a monthly calendar, and all-time stats. The weekly percentage compares completed study hours with the same weekday and time last week. Weeks begin on Monday in Philadelphia.
- **Delete your account** from Profile. Your photos, timelapses, and account are all removed.

## Local development

Use Node.js 22.13+ on the 22.x line or 24.3+ on the 24.x line. From a checkout of this repository, run:

```sh
npm ci
cp .env.example .env
```

Fill in the public client settings for your development project, then run `npm start` to open the web app with live reload.

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Public anon key for that project |
| `EXPO_PUBLIC_GIPHY_API_KEY` | Optional key for GIF search in messages |

| Command | Purpose |
| --- | --- |
| `npx expo install <package>` | Add a dependency compatible with the project’s Expo SDK |
| `npx expo lint` | Run ESLint |
| `npx tsc --noEmit` | Check TypeScript |
| `npm run build` | Export the production website to `dist/` |
| `vercel` | Deploy an HTTPS preview for testing camera and sharing on a phone |
| `npx expo prebuild -p ios` | Generate the native iOS project (`ios/` is generated, not checked in) |
| `npx expo run:ios` | Build and run the iOS app on a simulator or a connected iPhone |
| `npx supabase db push` | Apply new database migrations to the linked Supabase project |

### The iOS app

The iOS app uses the same screens as the website. Where iOS needs different code, a file has a `.native.ts(x)` version next to it, for example `webFrames.native.ts` (timelapse photos as files) or `browserAlerts.native.ts` (focus alerts as notifications). Adding a package with native code, such as `expo-notifications`, needs a new native build (`npx expo prebuild -p ios`, then `npx expo run:ios`). JavaScript-only changes reload live from `npx expo start`.

Open a pull request for review before merging to `main`. Vercel deploys `main` to production. Database changes ship separately through Supabase migrations.

## Repository guide

The frontend uses Expo SDK 58 (React Native 0.88), React Native Web, TypeScript, Expo Router, and Reanimated for motion: titles come in a word at a time, numbers roll, and timers breathe, and all of it respects Reduce Motion. Supabase provides authentication, Postgres, Realtime, and file storage.

| Path | Contents |
| --- | --- |
| `src/app/` | Routes for Home, Explore, Sessions, Friends, and their detail screens |
| `src/components/` | Shared UI, including session charts, chats, and timelapse controls |
| `src/lib/` | Data access, authentication, timelapse recording (browser and iOS), moving a timelapse between devices (`handoff.ts`, `frameSync.ts`), and video sharing |
| `src/constants/theme.ts` | Colors, spacing, and the four text sizes (small 13, body 16, title 24, display 52) |
| `public/` | Browser page shell, home-screen manifest, and icons |
| `supabase/` | Database migrations, seed data, email templates, and the storage cleanup function |

For screen behavior, see the [frontend guide](docs/FRONTEND_GUIDE.md). For data access rules, database functions, and backend setup notes, see the [backend guide](docs/BACKEND_TASKS.md).

## Team

Sophie Li — frontend, components, and navigation.
Kevin Chen — database, authentication, and realtime features.
