# Releasing Study Buddy to the App Store and Google Play

Everything here needs your own developer accounts, so you do these steps. The code side is ready: `eas.json` has the build profiles, `app.json` has the store settings, and `site/` holds the privacy policy, terms, help and account-deletion pages.

## 0. Before the first build

1. **Fill in the legal placeholders** in `site/*.html`: `{{CONTROLLER_NAME}}`, `{{CONTROLLER_ADDRESS}}` (a city is enough if you don't want your street public), `{{CONTACT_EMAIL}}`, `{{EFFECTIVE_DATE}}`. One command does it:
   ```bash
   cd site && sed -i '' -e 's/{{CONTROLLER_NAME}}/Your Name/g' -e 's/{{CONTROLLER_ADDRESS}}/Thessaloniki/g' \
     -e 's/{{CONTACT_EMAIL}}/you@example.com/g' -e 's/{{EFFECTIVE_DATE}}/1 February 2027/g' *.html
   ```
   (On Linux, drop the `''` after `-i`.) The policy and terms are a solid starting point written for this app, not legal advice. Have a lawyer or your accountant glance at them, especially once Pro earns money.
2. **Publish the pages**: `npx --prefix functions firebase deploy --only hosting`. They appear at `https://<project-id>.web.app/privacy`, `/terms`, `/help` and `/delete-account`.
3. **EAS project**: `npx eas-cli@latest login`, then `npx eas-cli@latest init` (adds the project id to `app.json`).
4. **Build-time settings** go into EAS environment variables, not `.env`. For each of `production`, `preview` and `development`:
   ```bash
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_LOGTO_ENDPOINT --value https://<tenant>.logto.app --visibility plaintext
   # same for EXPO_PUBLIC_LOGTO_APP_ID, EXPO_PUBLIC_LOGTO_API_RESOURCE, EXPO_PUBLIC_SITE_URL,
   # EXPO_PUBLIC_REVENUECAT_IOS_KEY, EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
   npx eas-cli@latest env:create --environment production --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret
   npx eas-cli@latest env:create --environment production --name GOOGLE_SERVICES_PLIST --type file --value ./GoogleService-Info.plist --visibility secret
   ```
5. **App Check for release builds**: Firebase console › App Check › register the iOS app with **App Attest** and the Android app with **Play Integrity** (add the SHA-256 of the Play app signing key from Play Console › Setup › App signing). Then turn on enforcement for Firestore, Storage and Functions.
6. **Apple push key**: see SETUP.md, phase 4.

## 1. Build and submit

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --profile production --platform ios      # goes to TestFlight
npx eas-cli@latest submit --profile production --platform android  # goes to the internal testing track as a draft
```

Put your App Store Connect app id in `eas.json` › `submit.production.ios.ascAppId`. The first Android upload must be done by hand in Play Console (Google requires it), after that `eas submit` works with a Play service-account key (store it in EAS, never in git).

Test on TestFlight and the internal track first: sign in with Apple and with Google, finish onboarding, swipe, send a request between two test accounts, chat, propose a session, report and block, buy Pro with a sandbox account, download data, delete the account.

## 2. Store listing text

**Name:** Study Buddy
**Subtitle (iOS, 30 chars):** Find a study partner
**Short description (Play, 80 chars):** Swap what you know for what you need. Find a study partner near you or online.
**Category:** Education
**Keywords (iOS, 100 chars):** study partner,study group,tutor,exam,revision,university,college,learn,homework,classmate

**Description:**

> You’re good at something. Someone needs it.
>
> Study Buddy pairs students who can teach each other. You explain Accounting, they explain Mathematics: a fair swap, and both of you pass.
>
> • Discover students who are strong in what you find hard, and who need what you know
> • See a rough distance, or study online with anyone
> • Say “Study together”. When they say yes, you match
> • Chat, and propose a study session with a time and place. Add it to your calendar in one tap
> • Built for safety: 18+ only, photo checks, block and report everywhere, and nobody ever sees where you are
>
> For university, college, vocational school and online students.
>
> Study Buddy Pro (optional): see everyone who wants to study with you, filter by course and year, an exam boost, unlimited requests and undo a skip. Matching and chat are always free.

**Support URL:** `https://<site>/help` · **Privacy policy URL:** `https://<site>/privacy` · **Terms (EULA):** Apple's standard EULA plus `https://<site>/terms` in the description.

**Screenshots** need a real build: take them on TestFlight (6.9" iPhone: 1320 × 2868) and an Android phone. Suggested set: Discover card, the swap ticket, Requests, a match, chat with a study session, Pro.

## 3. Age rating

Study Buddy is for adults only, and it lets strangers chat and meet.

- **Apple** (age rating questionnaire): user-generated content and messaging: **Yes**; unrestricted web access: No; no mature themes in the app's own content. Then set **18+** under "Age Rating Override" (or choose 18+ in the new questionnaire). Apple's guideline 1.2 for apps with user content needs: a way to filter objectionable content (photo SafeSearch check), report (in every profile and chat), block (instant), and **acting on reports within 24 hours**, so check the Review reports screen daily.
- **Google Play** (IARC questionnaire): users can interact and exchange content: **Yes**; shares the user's location with others: **No** (only a rounded distance); digital purchases: **Yes**. Then Target audience: **18 and over** only.

## 4. Apple App Privacy (nutrition label)

Tracking: **No**. Data linked to the user, none used for tracking or advertising:

| Category | Type | Purpose |
|---|---|---|
| Contact info | Name (first name) | App functionality |
| User content | Photos, Other user content (bio, subjects), Customer support | App functionality |
| User content | Emails or text messages (in-app chat) | App functionality |
| Identifiers | User ID | App functionality |
| Location | Coarse location | App functionality |
| Purchases | Purchase history | App functionality |
| Sensitive info | none (birthday is used only for the age check; Apple lists it under "Other data") | |
| Other data | Birthday | App functionality |
| Diagnostics | none collected by the app | |

## 5. Google Play Data safety

- Data encrypted in transit: **Yes**. Users can request deletion: **Yes**. Account deletion URL: `https://<site>/delete-account`.
- Collected and shared: nothing is **shared** (processors acting for you don't count as sharing).
- Collected, required unless noted: Personal info › Name, User IDs, Other info (birthday, school, subjects); Photos; Messages › Other in-app messages; Location › Approximate location (optional); Financial info › Purchase history; App activity › Other user-generated content; Device or other IDs (push token, optional).
- Purposes for all: App functionality, Account management; for reports and App Check also Fraud prevention, security, and compliance.

## 6. Review notes (both stores)

> Sign in with Apple or Google; any account works. You must enter a birthday showing 18 or older. To see matching, create two accounts on two devices that teach each other's subjects (e.g. A teaches Accounting and wants Mathematics; B the opposite). Report and block are in the "…" menu on every card, profile and chat. Pro can be tested with a sandbox account. Location is optional and only a rough 1 km area is stored.
