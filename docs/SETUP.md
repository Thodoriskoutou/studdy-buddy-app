# Setting up Logto and Firebase

Phase 2 code is ready, but it needs a Logto tenant and a Firebase project. This is the one-time setup. Nothing here is a secret you paste into chat: the values below are public identifiers, and the only real secrets (Apple and Google client secrets) stay inside Logto.

The app's bundle id / package name is `app.studybuddy`. Change it in `app.json` **before** step 2 if you want a different one; it is hard to change after the app is in the stores.

## 1. Firebase project

1. In the [Firebase console](https://console.firebase.google.com), create a project (e.g. `study-buddy`). Analytics: off.
2. Upgrade to **Blaze** and set budget alerts at **€1** and **€10** (Google Cloud console › Billing › Budgets & alerts).
3. **Firestore**: create the database in **`eur3` (Europe)**, production mode.
4. **Storage**: create the default bucket in an EU location.
5. **Authentication**: click Get started. No sign-in providers need enabling; the app signs in with custom tokens from `exchangeToken`.
6. **App Check**: register the iOS app with App Attest and the Android app with Play Integrity. For development builds, add a debug token and put it in `.env` as `EXPO_PUBLIC_APP_CHECK_DEBUG_TOKEN`.
7. Project settings › Your apps: add an **iOS app** and an **Android app** with id `app.studybuddy`. Download `GoogleService-Info.plist` and `google-services.json` into the repo root (they are git-ignored).
8. Put your project id in `.firebaserc` instead of `REPLACE_WITH_FIREBASE_PROJECT_ID`.

## 2. Logto tenant

1. In [Logto Cloud](https://cloud.logto.io), create a tenant in the **EU** region. Turn on 2FA for your Logto account.
2. **Connectors › Social**: add **Apple** and **Google** (each needs credentials from Apple Developer and Google Cloud; Logto's connector pages walk through it). No other connectors.
3. **API resources**: create one with identifier `https://api.studybuddy.app`, access token lifetime 3600 seconds.
4. **Applications**: create a **Native** app.
   - Redirect URI: `app.studybuddy://callback`
   - Post sign-out redirect URI: `app.studybuddy://callback`
   - Refresh token: rotation on.
5. Copy the tenant endpoint (e.g. `https://abc123.logto.app`) and the app ID.

## 3. Configure the code

```bash
cp .env.example .env               # fill in EXPO_PUBLIC_LOGTO_ENDPOINT and EXPO_PUBLIC_LOGTO_APP_ID
echo "LOGTO_ENDPOINT=https://abc123.logto.app" > functions/.env.<your-project-id>
```

## 4. Deploy the backend

```bash
cd functions && npm install && cd ..
npx --prefix functions firebase login
npx --prefix functions firebase deploy --only firestore,storage,functions
```

Then in Google Cloud console › Firestore › TTL, add a TTL policy on collection `rateLimits`, field `expireAt`.

### Photos and Discover (phase 3)

These are one-time steps in the Google Cloud console for the same project:

1. **Cloud Vision API**: APIs & Services › Enable APIs › "Cloud Vision API". The photo check uses SafeSearch on the EU endpoint. The first 1,000 photos a month are free.
2. **Signed photo links**: IAM › find the service account `PROJECT_NUMBER-compute@developer.gserviceaccount.com` (the one Cloud Functions runs as) and give it the role **Service Account Token Creator** on itself. Without it, Discover can't create the 15-minute photo links.
3. **Storage bucket in the EU**: when you first open Storage in the Firebase console, pick an EU location (the default follows Firestore, `eur3`). The photo function is triggered by uploads to this bucket.
4. **Indexes**: `firebase deploy --only firestore` also deploys `firestore.indexes.json` (two indexes Discover needs). They take a few minutes to build.

Budget check: Discover reads roughly 100 to 250 documents per refresh, so the free 50,000 reads a day covers a few hundred refreshes. The €1 budget alert will tell you long before it matters.

### Requests, chat and notifications (phase 4)

1. **Indexes**: `firebase deploy --only firestore` adds two more indexes (your chats list and incoming requests). Wait until they show "Enabled" in the console.
2. **New functions**: the same deploy command ships `sendRequest`, `listRequests`, `revealRequest`, `respondToRequest`, `sendMessage`, `proposeSession`, `answerSession`, `registerPushToken`, `removePushToken` and the `onBlock` Firestore trigger. The first deploy of a Firestore trigger may ask to enable Eventarc; say yes.
3. **iOS push (APNs)**: in the Apple Developer portal create an APNs key (Keys › + › Apple Push Notifications service), download the `.p8` file once, then in Firebase console › Project settings › Cloud Messaging › Apple app configuration upload it with its Key ID and your Team ID. Keep the `.p8` file out of git. Android push needs no extra step.
4. **Push is opt-in**: the app asks once, after your first sent request, and only then shows the system prompt. Notifications never show message text on the lock screen, only who wrote.

Budget check: a message is one write plus one update; Firebase Cloud Messaging is free.

### Pro, settings, safety and your data (phase 5)

**Secrets first.** Three functions use secrets from Google Secret Manager, and the deploy stops if they don't exist. Create them once (each command asks you to paste the value; nothing goes in git or chat):

```bash
npx --prefix functions firebase functions:secrets:set REVENUECAT_API_KEY      # RevenueCat › Project settings › API keys › Secret API key (v1)
npx --prefix functions firebase functions:secrets:set REVENUECAT_WEBHOOK_AUTH  # any long random string, e.g. "Bearer " + openssl rand -hex 32
npx --prefix functions firebase functions:secrets:set LOGTO_M2M_SECRET        # from step 3 below
```

1. **RevenueCat**
   - Create the products in App Store Connect and Google Play: a 1-week subscription (€1.99), a 1-month subscription (€4.99) and a 6-month subscription (€17.99). App Store subscriptions can't run for 5 months, so "Semester" is 6 months.
   - In RevenueCat: add both apps, create the entitlement **`pro`** and attach all three products, then make the **current** offering hold three packages with the identifiers **`week`**, **`semester`** and **`month`** (or the built-in weekly, six-month and monthly packages; the app maps both).
   - Integrations › Webhooks: URL `https://europe-west1-<project-id>.cloudfunctions.net/revenueCatWebhook`, Authorization header = exactly the value you stored in `REVENUECAT_WEBHOOK_AUTH`.
   - Put the **public** SDK keys in `.env` as `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Without them the Pro screen says Pro isn't available yet.
2. **Admins** (report review): in the Firestore console create `admins/<your uid>` with any field, e.g. `addedAt`. Your uid is your Logto user id (Firebase console › Authentication). Settings then shows "Review reports". Three upheld reports suspend an account.
3. **Logto machine-to-machine app** (so Delete account also deletes the sign-in account): Logto console › Applications › Create › Machine-to-machine, give it the **Logto Management API access** role. Put its App ID in `functions/.env.<project>` as `LOGTO_M2M_APP_ID=…` and its secret in the `LOGTO_M2M_SECRET` secret. On Logto Cloud also set `LOGTO_MANAGEMENT_RESOURCE=https://<tenant-id>.logto.app/api` if you use a custom domain.
4. **TTL policies** (Google Cloud console › Firestore › TTL): collection `reportEvidence`, field `expireAt`. Reported chats are then removed after 30 days.
5. **Storage lifecycle** for data exports (Cloud Storage › your bucket › Lifecycle › Add rule): delete objects with prefix `exports/` older than 8 days. Links last 7 days.
6. **Deletion follow-ups**: if any step of Delete account fails (for example Logto was down), the uid lands in `deletionFollowUps`. Check that collection weekly and finish those by hand; GDPR gives you 30 days.
7. **Website**: the privacy policy, terms, help and account-deletion pages are in `site/` and deploy with Firebase Hosting (phase 6, see STORE.md). Set `EXPO_PUBLIC_SITE_URL` to that address.
8. **Report retention**: add a second TTL policy on collection `reports`, field `expireAt`. Resolved reports are then removed after 12 months, as the privacy policy says.

### Launch (phase 6)

See [STORE.md](STORE.md) for the legal pages, EAS builds, store listings, age ratings and privacy labels, and [SECURITY-REVIEW.md](SECURITY-REVIEW.md) for the pre-launch review.

## 5. Run the app

React Native Firebase needs a development build (Expo Go can't load it):

```bash
npx expo run:ios       # on a Mac with Xcode
npx expo run:android   # with Android Studio
# or in the cloud:
npx eas-cli@latest build --profile development
```

## Tests

```bash
npm test                         # app unit tests
cd functions && npm test         # function unit tests
cd functions && npm run test:rules   # Firestore + Storage rules in the emulator (needs Java 21+)
```
