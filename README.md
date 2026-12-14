# Study Buddy

More than a study partner. A mobile app that matches students on what they can teach and what they want to learn.

## Stack

- React Native + Expo (TypeScript), Expo Router
- Sign-in: Logto (Apple and Google); a Cloud Function exchanges the Logto token for a Firebase custom token
- Firebase in the EU: Firestore (`eur3`), Cloud Storage, Cloud Functions (`europe-west1`), Cloud Messaging
- RevenueCat for Pro
- Motion: Reanimated, Gesture Handler, expo-haptics

## Run it

```bash
npm install
npx expo start
```

Sign-in and Firebase need a development build and a Logto + Firebase setup: see [docs/SETUP.md](docs/SETUP.md).

```bash
npx tsc --noEmit   # typecheck
npx expo lint      # lint
npm test           # unit tests
cd functions && npm test && npm run test:rules   # functions and rules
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
2. Logto sign-in, `exchangeToken` and `completeOnboarding` functions, Firestore/Storage rules with emulator tests (done)
3. Photo pipeline, profiles, Discover, location distance filter (done)
4. Requests, matches, chat, study sessions, push notifications (done)
5. Pro (RevenueCat), settings, report review, delete and export data (done)
6. Polish, security review, privacy policy and terms, store setup (this phase; releasing: docs/STORE.md)

Secrets never go in git. App configuration lives in `.env` (see `.env.example`); function settings in `functions/.env.<project>`.

```
functions/        Cloud Functions (europe-west1): exchangeToken, completeOnboarding, processPhotoUpload,
                  setPhotos, photoUrls, updateProfile, updateLocation, discoverFeed,
                  sendRequest, listRequests, revealRequest, respondToRequest, sendMessage,
                  proposeSession, answerSession, registerPushToken, removePushToken, onBlock,
                  revenueCatWebhook, syncPro, startBoost, undoSkip, setPaused, listBlocked,
                  requestExport, deleteAccount, adminDeleteAccount, onReport, listReports,
                  resolveReport
firestore.rules   Firestore security rules, tested in functions/test/rules
storage.rules     Storage security rules
site/             Privacy policy, terms, help and account deletion pages (Firebase Hosting)
eas.json          EAS build and submit profiles
```
