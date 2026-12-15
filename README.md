# Study Buddy

More than a study partner. A mobile app that matches students on what they can teach and what they want to learn.

## Stack

- React Native + Expo (TypeScript), Expo Router
- Supabase in the EU (Frankfurt): Postgres with row-level security, Storage, Auth (Apple and Google), Realtime, Edge Functions
- Expo push notifications
- RevenueCat for Pro
- Motion: Reanimated, Gesture Handler, expo-haptics

## Run it

```bash
npm install
npx expo start
```

Sign-in and the backend need a development build and a Supabase project: see [docs/SETUP.md](docs/SETUP.md).

```bash
npx tsc --noEmit   # typecheck
npx expo lint      # lint
npm test           # unit tests
cd supabase && npm test && npm run test:db   # server logic and database security rules
```

## Layout

```
src/
  app/            Routes (Expo Router). Every file is a screen.
    welcome.tsx   Sign in with Apple or Google
    onboarding/   Name, birthday, school, photos, teach & learn, tags
    (tabs)/       Discover, Requests, Chats, Profile with the floating tab bar
    match/[id]    "You complete each other" celebration after a match
    chat/[id]     Chat with study-session proposals
    pro           Study Buddy Pro paywall (RevenueCat)
    settings      Appearance, notifications, haptics, pause, blocked people, data export, delete account
    admin         Report review queue (admins only)
  components/     Shared UI: Button, Chip, SwapTicket, OnboardingStep, Logo, Icon
  features/       Feature logic (onboarding draft, age check, data lists)
  lib/            Auth and link helpers
  theme/          Design tokens (colour, type, spacing, motion) and light/dark theme
```

## Build phases

1. Scaffold, theme, navigation, onboarding screens (done)
2. Sign-in, onboarding, security rules with tests (done; moved from Firebase + Logto to Supabase in December 2026)
3. Photo pipeline, profiles, Discover, location distance filter (done)
4. Requests, matches, chat, study sessions, push notifications (done)
5. Pro (RevenueCat), settings, report review, delete and export data (done)
6. Polish, security review, privacy policy and terms, store setup (this phase; releasing: docs/STORE.md)

Secrets never go in git. App configuration lives in `.env` (see `.env.example`); server secrets in `supabase/functions/.env` (see its `.env.example`), set with `npx supabase secrets set`.

```
supabase/
  migrations/     Tables, row-level security, database functions and storage buckets
  functions/api/  One Edge Function serving every app action: completeOnboarding, updateProfile,
                  updateLocation, setPaused, processPhoto, setPhotos, photoUrls, discoverFeed,
                  undoSkip, startBoost, sendRequest, listRequests, revealRequest, respondToRequest,
                  sendMessage, proposeSession, answerSession, registerPushToken, removePushToken,
                  listBlocked, requestExport, deleteAccount, adminDeleteAccount, listReports,
                  resolveReport, syncPro
  functions/revenuecat-webhook/   Keeps Pro in sync with RevenueCat
  functions/_shared/              Pure logic shared by the functions (tested with Vitest)
  tests/          Unit tests, and tests/db for the database security rules
site/             Privacy policy, terms, help and account deletion pages (static, e.g. Cloudflare Pages)
eas.json          EAS build and submit profiles
```
