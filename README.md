# dormant

**Find a spot. Lock in. Study with friends.**

Dormant is a study app for Penn students. You find study spots on campus, see how many people are studying there, start a timed study session, and see what your friends are working on. Only people with a Penn email (`@upenn.edu`, including school subdomains like `@seas.upenn.edu`) can make an account.

Spark Blue final project.

- **Design:** [Figma — Spark Final Project](https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project)

## Features

| Screen | What it does |
| --- | --- |
| **Auth** | Sign up with a Penn email, log in, and reset your password. |
| **Home** | Time-of-day greeting, streak, weekly hours, nearby study spots, and friends studying now. Pull down and release to refresh. Friends' shared timelapses autoplay in the feed and have comments. |
| **Explore** | Search and browse campus study spots. Spot details show photos, amenities, hours, a map, and how many people are studying there. |
| **Study session** | Start an Open or Focus session, tag topics, and pause or end the timer. Record a camera timelapse and use the full-screen gear to choose no dimming, dimming with the timer visible, or dimming everything. |
| **Sessions** | Browse weekly, monthly, and all-time stats. Your feed includes sessions with or without timelapses. Timelapses autoplay, and shared posts show comments. |
| **Friends & plans** | Add friends, see who's studying and check the weekly leaderboard, or invite friends to a study plan. Pick a start time and length using scroll wheels. New plans suggest the next 15-minute start. |
| **Profile** | Set your name, username, and study preferences. Drag or zoom a photo in a circular preview before saving it. Tap profile photos or names in feeds and comments to open profiles. |

## Tech stack

| Layer | Choice |
| --- | --- |
| Website | [Expo](https://expo.dev) for the web (React Native Web) + TypeScript, hosted on [Vercel](https://vercel.com) at [trydormant.vercel.app](https://trydormant.vercel.app) |
| Navigation | Expo Router (file-based routes, bottom tabs) |
| Backend | [Supabase](https://supabase.com): Postgres database, auth, realtime |
| Auth | Supabase email + password with email confirmation, limited to `upenn.edu` |

Dormant is a website only (no App Store app). On phones, people add it to their home screen, where it opens full screen like an app.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 20 or newer

### Setup

```bash
git clone https://github.com/sophieli08/dormant.git
cd dormant
npm install
cp .env.example .env    # then fill in the Supabase values (ask a teammate)
npm start               # opens the site in your browser and reloads as you save
```

`npm run build` makes the production site in `dist/` (what Vercel runs). To try it on your phone before it goes live, deploy a preview with `vercel` (not `vercel --prod`): phones only allow the camera on `https` sites, so the timelapse won't work from your laptop's dev server.

### Environment variables

| Name | Where to find it |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard → Project Settings → API |

Never commit `.env`. Only `.env.example`, which has no real values, goes in git.

## Project structure

```
src/
  app/                  Screens (Expo Router: each file is a route)
    (auth)/             Login, sign up, forgot password
    (tabs)/             Home, Explore, Sessions, Friends
    spot/[id].tsx       Study spot detail
    session.tsx         Active study session timer
  components/           Reusable UI (buttons, cards, inputs, tab bar)
  constants/theme.ts    Colors, fonts, spacing from the Figma file
  lib/api.ts            Every data call the app makes (see below)
  lib/supabase.ts       Supabase client
  types/                Shared TypeScript types
assets/images/          Photos and images exported from Figma
supabase/migrations/    Database schema and policies (SQL)
```

### How frontend and backend connect

Most data calls go through `src/lib/api.ts`, including study spots, sessions, and friends. Supabase stores shared data. Unshared timelapse frames stay in the browser's IndexedDB.

Step-by-step guides: [Frontend guide](docs/FRONTEND_GUIDE.md) · [Backend tasks](docs/BACKEND_TASKS.md)

## Contributing

1. Pull the latest `main`: `git checkout main && git pull`
2. Make a branch: `git checkout -b feature/explore-search`
3. Commit small, clear changes: `git commit -m "Add search bar to Explore"`
4. Push: `git push -u origin feature/explore-search`
5. Open a pull request on GitHub. Your teammate reviews it, then you merge.

Don't push straight to `main`.

## Team

| Name | Role |
| --- | --- |
| Sophie Li | Frontend: screens, components, navigation |
| Kevin Chen | Backend: Supabase schema, auth, data, realtime |
