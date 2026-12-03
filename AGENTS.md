This is a website built with Expo (React Native Web) and Expo Router, hosted on Vercel. It is web-only: there is no iOS or Android app. Design mobile-first (most people use it on a phone, often added to the home screen), but every feature has to work in a browser.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npm start                   # dev server in the browser (expo start --web)
npm run build               # production build into dist/ (expo export -p web), what Vercel runs
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo lint               # lint
npx tsc --noEmit            # typecheck
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Rules

- Web only: don't add native-only libraries (ones that don't support the web) or `Platform.OS` branches, and don't add `.web.tsx` / `.ios.tsx` variants. Browser APIs (`navigator`, `document`, `window`, IndexedDB) are fine to use directly.
- `public/` is copied to the site as-is: `index.html` (the page shell, viewport, loading screen), `manifest.json` and `icons/` (Add to Home Screen).
- Deploys: pushing to `main` deploys to production on Vercel. `vercel` (without `--prod`) makes a private preview link.
