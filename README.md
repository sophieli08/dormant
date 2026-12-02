# dormant

**Find a spot. Lock in. Study with friends.**

Dormant is a study app for Penn students. You find study spots on campus, see how many people are studying there, start a timed study session, and see what your friends are working on. Only people with a Penn email (`@upenn.edu`, including school subdomains like `@seas.upenn.edu`) can make an account.

Spark Blue final project.

- **Design:** [Figma — Spark Final Project](https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project)

## Features

| Screen | What it does |
| --- | --- |
| **Auth** | Log in, sign up (one form: name, Penn email, password, confirm), forgot/reset password. Penn emails only. |
| **Home** | Greeting, day streak, hours this week, **Lock in** button, campus spots, friends studying now. |
| **Explore** | Search and browse study spots with distance and how many people are studying there. |
| **Spot detail** | Photo, about, features (Wi-Fi, outlets, seating, group rooms), hours, location, **Start locking in**. |
| **Study session** | Live timer, pause, project label, "N others studying here", **End session**. Optional camera **timelapse** of your session (planned). |
| **Sessions** | Weekly/monthly/all-time hours chart and recent sessions. |
| **Friends** | Friends studying now, this week's leaderboard with the friend average, friend activity feed, and adding friends. |

## Tech stack

| Layer | Choice |
| --- | --- |
| App | [Expo](https://expo.dev) (React Native) + TypeScript |
| Navigation | Expo Router (file-based routes, bottom tabs) |
| Backend | [Supabase](https://supabase.com): Postgres database, auth, realtime |
| Auth | Supabase email + password with email confirmation, limited to `upenn.edu` |

The same code runs on iOS, Android, and the web.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 20 or newer
- [Expo Go](https://expo.dev/go) on your phone (optional, to run the app on a real device)

### Setup

```bash
git clone https://github.com/sophieli08/dormant.git
cd dormant
npm install
cp .env.example .env    # then fill in the Supabase values (ask a teammate)
npx expo start
```

After `npx expo start`, scan the QR code with your phone's camera (iOS) or the Expo Go app (Android). You can also press `w` to open it in a browser, or `i` for the iOS simulator.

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

Screens never talk to the database directly. They only call functions in `src/lib/api.ts`, such as `getSpots()`, `startSession()`, and `getFriendsStudying()`. While the backend is being built, these functions return mock data. To connect a feature to the backend, replace the body of the function with a real Supabase query. Keep the same name and return type and the screens won't need to change.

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
