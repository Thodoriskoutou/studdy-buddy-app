# Security review before launch

## Update, 15 December 2026: moved to Supabase

The backend moved from Firebase + Logto to Supabase. The phase 6 review below was redone for the new backend:

| Area | Now |
|---|---|
| Data access | Row-level security on every table, deny by default. The app may only **read** its own account, entitlement and admin row, profiles of itself and of people it is matched with, its own matches and their messages. Every write goes through a database function that checks the caller, or through the `api` Edge Function with the service key. Tables without a policy (`locations`, `push_tokens`, `rate_limits`, `report_evidence`, `deletion_follow_ups`, `blocks`, `skips`, `requests`) can't be read by the app at all. |
| Tests | `supabase/tests/db/rls.test.sql`: 69 checks (46 allowed, 23 refused) on a real Postgres, covering the stranger-account attempts in the table below plus suspension, deletion and the upload rule. |
| Photos | Uploads go to a private `uploads` bucket, only into the user's own folder and only as `.jpg`. The server strips EXIF/GPS, comments and trailing data, checks size, runs the Vision check, then publishes to the private `photos` bucket. Photos are only ever served as 15-minute signed links. |
| Functions | Identity always comes from the verified sign-in token, never the request body. Suspended or deleting accounts are refused. Per-user rate limits kept. |
| **Fixed while moving** | A locked request (non-Pro) used to carry the sender's user id, so a curious user could look the sender up without paying. Locked requests now have an opaque id. |
| Suspension | Three upheld reports now also ban the account in Supabase Auth, so it can't sign in again. |
| App Check | **Removed.** Supabase has no equivalent. The risk it covered (scripts calling the API) is limited by rate limits and the fact that every action needs a real Apple or Google account. |
| Secrets | Service key and RevenueCat secrets live only in Supabase function secrets. The app holds only the publishable key. Sessions are in the secure keychain. |
| Dependencies | `npm audit --omit=dev`: server **0**; app 6 moderate, all in `css-what` (react-native-svg's CSS parser, unused) and `minimatch` (build tooling), none shipped. The Firebase SDK findings are gone with Firebase. |

Still on you at launch: 2FA on the Supabase, RevenueCat, Apple and Google accounts; set `GOOGLE_VISION_API_KEY` (photos are unchecked without it); move to the Supabase Pro plan for backups and no pausing.

---

## Original review (Firebase, 14 December 2026)

Checked against the security plan's launch checklist on 14 December 2026.

## Result

Two problems were found and fixed in this phase. Nothing else is open.

| # | Finding | Fix |
|---|---|---|
| 1 | `photoUrls` gave photo links to anyone with a match document, including **blocked or closed** matches. The Storage rules already required an active match, but the function did not. | It now requires `status == 'active'`, like the rules. Covered by the access test below. |
| 2 | `users/{uid}.settings` accepted any map, so the app could store arbitrary data there. | Rules now allow only `push`, `paused` and `haptics`, each a true/false. Rules test added. |
| 3 | `.secret.local` (emulator secrets) wasn't in `.gitignore`. | Added. |

## What was checked

**Access test from a second account** (Firebase emulator, all expected results):

| Attempt by a stranger, X | Result |
|---|---|
| Reveal a request sent to someone else | refused (not found) |
| Accept a request meant for someone else | refused |
| Get photo links of someone they're not matched with | refused |
| Write into another pair's chat, or propose a session there | refused (not found) |
| Open the report queue or resolve a report | refused (not an admin) |
| Start a Pro boost without Pro | refused |
| Call any function while signed out | refused (unauthenticated) |
| Get photo links after being blocked | refused |
| Message after being blocked | refused |
| Fake RevenueCat webhook with a wrong secret | 401, no Pro written |
| Delete someone else's account through the admin path | refused (not an admin) |

**Firestore and Storage rules**: 47 emulator tests, one per allowed and per refused action. Every collection without a rule is closed (`locations`, `pushTokens`, `rateLimits`, `reportEvidence`, `deletionFollowUps`, Storage `uploads/` reads and `exports/`).

**Functions**: every callable has App Check enforced (off only in the emulator), takes identity from the verified token, never from the request body, and has a per-user rate limit where it costs money or touches other people. Global cap of 5 instances per function.

**Secrets**: none in git (searched for key and certificate patterns). RevenueCat and Logto secrets live in Secret Manager; app keys are public identifiers. Tokens are in the secure keychain.

**Dependencies** (`npm audit --omit=dev`):
- Cloud Functions: **0** vulnerabilities.
- App: 17 reported (11 high, 6 moderate), and **none of them ship in the app**. They're in `@grpc/grpc-js` and `firebase` (the JavaScript SDK that `@react-native-firebase` lists but doesn't bundle, because the app uses the native SDKs), in `css-what`/`css-select` (used only by react-native-svg's CSS parser, which the app doesn't import), and in `minimatch` (build tooling). Checked by listing every module in the release bundle's source map: zero files from these packages. The suggested `npm audit fix --force` would downgrade Expo to SDK 52 and React Native Firebase to v20, so it isn't applied. Re-run `npm audit` with each Expo SDK upgrade.

**Privacy**: location stored only as a ~1 km cell, distances rounded with a per-pair offset; photos re-encoded without EXIF/GPS; notifications never contain message text; data export contains only the user's own data; account deletion covers every collection and file (emulator-tested), with follow-ups recorded if a step fails.

## Still to do by you at launch

- Turn on App Check **enforcement** in the Firebase console after registering App Attest and Play Integrity (see STORE.md).
- Budget alerts at €1 and €10 (phase 1) are in place: keep them.
- 2FA on the Logto, Firebase/Google Cloud, RevenueCat, Apple and Google Play accounts.
- Check the Review reports screen daily (Apple requires action on reports within 24 hours) and `deletionFollowUps` weekly.
