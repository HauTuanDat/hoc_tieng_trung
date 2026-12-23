This is an Expo/React Native mobile application (`MocNgu.Mobile`). Prioritize mobile-first patterns, performance, offline resilience, and cross-platform compatibility (iOS, Android, Web).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Architecture & Navigation

This app uses **custom state-driven tab navigation** rather than Expo Router (do **not** introduce `expo-router` or a `src/app/` directory):

- `App.tsx`: Root shell managing boot hydration (`initApiStorage` + `flushPendingOfflineSync`), authenticated user state, active `TabKey` (`dashboard`, `vocab`, `practice`, `arena`, `profile`, plus contextual tabs `speaking` and `chat`), HSK level/page selection, and global `expo-audio` playback mode outside `SpeakingScreen`.
- `src/navigation/`: Navigation chrome such as `BottomNavBar.tsx` (`NavTab` items and bottom safe-area tab bar).
- `src/screens/`: Top-level screen containers (`AuthScreen`, `DashboardScreen`, `VocabScreen`, `PracticeScreen`, `SpeakingScreen`, `ChatScreen`, `ArenaScreen`, `ProfileScreen`).
- `src/features/`: Feature-scoped modules (sub-components, hooks, helpers, and styles such as `src/features/profile/profileStyles.ts`) extracted to keep screen containers focused and maintainable.
- `src/services/`: Modular API and offline-first storage layer:
  - `storageAndClient.ts`: `AsyncStorage` keys, server URL resolution, auth hydration, `fetchJson`, health check, and offline storage helpers.
  - `offlineSync.ts`: Idempotent pending queues and `flushPendingOfflineSync` for vocabulary progress, skill activities, and ranked Arena matches.
  - `authApi.ts`: Login, registration, offline guest session, logout, profile updates, and password changes.
  - `studyApi.ts`: Dashboard summary, HSK lesson & catalog loading with offline fallback, word progress toggling, skill activity logging, and accent-folded vocabulary search.
  - `aiAndArenaApi.ts`: Ranked Arena standings/match submission, AI tutor chat, and cross-platform pronunciation audio upload.
  - `api.ts`: Clean barrel file re-exporting all service modules so screen imports remain stable.
- `src/components/`, `src/data/`, `src/theme.ts`, `src/types.ts`: Shared SVG icons/UI primitives, bundled offline HSK 1–6 vocabulary, theme tokens, and shared TypeScript interfaces.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
