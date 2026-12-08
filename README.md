# Dormant

Dormant helps Penn students find a place to study, see which friends are there, and track time together. It runs in a browser and can be added to a phone’s home screen. Sign up with a Penn email address, including school subdomains such as `@seas.upenn.edu`.

[Open Dormant](https://trydormant.vercel.app) · [Spark Blue final project design](https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project)

## Using Dormant

- **Find a spot.** Explore campus study spots by location, hours, amenities, and how many people are studying there.
- **Track a session.** Start an open timer or use Focus mode for timed work blocks and breaks. Tag topics and study partners, move between spots, and optionally record a camera timelapse.
- **Share a timelapse.** Recorded timelapses post to your friends’ feed. Add a caption, choose where a song preview starts, send the post to friends in Dormant, or share the video from the recap, session history, or your posted timelapse. In the feed, tap **Save & share** on your post. On supported phones, the share sheet offers destinations such as Instagram, Messages, and Photos. Other browsers can download the file.
- **Study together.** Add friends by username or QR link, join groups, invite people to study plans, and coordinate in direct or group messages.
- **Review your hours.** Sessions shows daily bars for the week, a monthly calendar, and all-time stats. The weekly percentage compares completed study hours with the same weekday and time last week. Weeks begin on Monday in Philadelphia.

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

Open a pull request for review before merging to `main`. Vercel deploys `main` to production. Database changes ship separately through Supabase migrations.

## Repository guide

The frontend uses Expo SDK 58, React Native Web, TypeScript, and Expo Router. Supabase provides authentication, Postgres, Realtime, and file storage.

| Path | Contents |
| --- | --- |
| `src/app/` | Routes for Home, Explore, Sessions, Friends, and their detail screens |
| `src/components/` | Shared UI, including session charts, chats, and timelapse controls |
| `src/lib/` | Data access, authentication, browser recording, and video sharing |
| `src/constants/theme.ts` | Colors, typography, and spacing |
| `public/` | Browser page shell, home-screen manifest, and icons |
| `supabase/` | Database migrations, seed data, email templates, and the storage cleanup function |

For screen behavior, see the [frontend guide](docs/FRONTEND_GUIDE.md). For data access rules, database functions, and backend setup notes, see the [backend guide](docs/BACKEND_TASKS.md).

## Team

Sophie Li — frontend, components, and navigation.
Kevin Chen — database, authentication, and realtime features.
