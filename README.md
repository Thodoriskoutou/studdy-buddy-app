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

Then open it in a development build or Expo Go on your phone (press `i` or `a` for a simulator).

```bash
npx tsc --noEmit   # typecheck
npx expo lint      # lint
npm test           # unit tests
```

## Layout

```
src/
  app/            Routes (Expo Router). Every file is a screen.
    welcome.tsx   Sign in with Apple or Google
    onboarding/   Name, birthday, school, photos, teach & learn, tags
    (tabs)/       Discover, Requests, Chats, Profile with the floating tab bar
  components/     Shared UI: Button, Chip, SwapTicket, OnboardingStep, Logo, Icon
  features/       Feature logic (onboarding draft, age check, data lists)
  lib/            Auth and link helpers
  theme/          Design tokens (colour, type, spacing, motion) and light/dark theme
```

## Build phases

1. Scaffold, theme, navigation, onboarding screens (this phase)
2. Logto sign-in, `exchangeToken` function, Firestore profile writes, photo pipeline
3. Discover, requests, matches, chat, location distance filter
4. Pro (RevenueCat), settings, delete and export data, launch checks

Secrets (Firebase, Logto, RevenueCat keys) never go in git; see `.env.example` once phase 2 adds it.
