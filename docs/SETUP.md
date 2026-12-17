# Setting up Supabase

The backend runs on [Supabase](https://supabase.com): Postgres with row-level security for data, Storage for photos and exports, Supabase Auth for Apple and Google sign-in, and two Edge Functions (`api` and `revenuecat-webhook`). Push notifications go through Expo's push service. Everything here fits the Supabase free plan.

Nothing here is a secret you paste into chat. The values the app needs (project URL and publishable key) are public; the real secrets (service keys, RevenueCat secret, Apple and Google client secrets) stay in the Supabase dashboard or in `supabase functions secrets`.

The app's bundle id / package name is `app.studybuddy`. Change it in `app.json` **before** step 2 if you want a different one; it is hard to change after the app is in the stores.

## 1. Supabase project

1. In the [Supabase dashboard](https://supabase.com/dashboard), create a project in **Central EU (Frankfurt)**. Save the database password in your password manager. Turn on 2FA for your Supabase account.
2. Project Settings › API keys: copy the **Project URL** and the **publishable** key (`sb_publishable_…`, or the legacy `anon` key). They go in `.env` in step 3.
3. Free plan note: a free project pauses after a week with no traffic. Unpause it from the dashboard; upgrade to Pro (about $25 a month) before launch so it never pauses and gets daily backups.

## 2. Sign-in (Supabase Auth)

Authentication › Sign In / Providers:

1. **Email**: turn on, with **Confirm email** on and a minimum password length of 8. The app offers "Continue with email" next to Apple and Google. **Anonymous sign-ins**: off.
2. **Apple**: turn on. Client IDs: `app.studybuddy` (native iOS sign-in) plus the Services ID you create for Android/web sign-in. Add the secret key Supabase asks for (from Apple Developer › Keys, "Sign in with Apple"). Supabase's Apple guide walks through it.
3. **Google**: turn on with a Web client ID and secret from Google Cloud › APIs & Services › Credentials.
4. Authentication › URL Configuration: add `app.studybuddy://callback` to **Redirect URLs** (Apple/Google sign-in, and the links in confirmation and password reset emails).
5. Supabase's built-in email sender is limited to a few emails an hour. Before launch, set up custom SMTP (Authentication › Emails › SMTP settings), e.g. with Resend or Brevo on their free plans.

Your user id is shown in Authentication › Users after you first sign in.

## 3. Configure the code

```bash
cp .env.example .env      # fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY
cp supabase/functions/.env.example supabase/functions/.env   # server secrets, see step 5 (git-ignored)
```

## 4. Deploy the backend

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push                                   # tables, security rules, storage buckets
npx supabase functions deploy api revenuecat-webhook --no-verify-jwt
npx supabase secrets set --env-file supabase/functions/.env
```

`--no-verify-jwt` is intended: the `api` function checks the sign-in token itself (and refuses suspended accounts), and the webhook is checked with its own secret.

Every later schema change is a new file in `supabase/migrations/` and goes live with `npx supabase db push`.

## 5. Server secrets (`supabase/functions/.env`)

| Name | Where it comes from | Needed for |
|---|---|---|
| `GOOGLE_VISION_API_KEY` | Google Cloud › enable "Cloud Vision API" › Credentials › API key, restricted to the Vision API | Photo safety check. Without it photos are accepted unchecked and the function logs a warning. **Set it before launch.** First 1,000 photos a month are free. |
| `REVENUECAT_API_KEY` | RevenueCat › Project settings › API keys › Secret key (v1) | Pro sync and deleting the RevenueCat customer on account deletion |
| `REVENUECAT_WEBHOOK_AUTH` | Any long random string, e.g. `Bearer ` + `openssl rand -hex 32` | Checks that webhook calls come from RevenueCat |
| `EXPO_ACCESS_TOKEN` | expo.dev › Account settings › Access tokens (optional) | Only if you turn on "enhanced push security" in Expo |

`SUPABASE_URL` and the service key are provided to Edge Functions automatically.

## 6. Push notifications

The app gets an Expo push token and the server sends through Expo's push service (free).

1. Run `npx eas-cli@latest init` once and put the project id it prints in `.env` as `EAS_PROJECT_ID`.
2. **iOS**: `npx eas-cli@latest credentials` creates and uploads the APNs key for you.
3. **Android**: Android push still goes through Firebase Cloud Messaging, so create a free Firebase project (Spark plan, no card) only for this: add an Android app `app.studybuddy`, download `google-services.json` into the repo root (git-ignored) or point `GOOGLE_SERVICES_JSON` at it, and upload an FCM V1 service-account key with `npx eas-cli@latest credentials`. Nothing else in Firebase is used.
4. Push is opt-in: the app asks once, after your first sent request. Notifications never show message text on the lock screen, only who wrote.

## 7. Pro (RevenueCat)

1. Create the products in App Store Connect and Google Play: a 1-week subscription (€1.99), a 1-month subscription (€4.99) and a 6-month subscription (€17.99). App Store subscriptions can't run for 5 months, so "Semester" is 6 months.
2. In RevenueCat: add both apps, create the entitlement **`pro`** and attach all three products, then make the **current** offering hold three packages with the identifiers **`week`**, **`semester`** and **`month`** (or the built-in weekly, six-month and monthly packages; the app maps both).
3. Integrations › Webhooks: URL `https://<project-ref>.supabase.co/functions/v1/revenuecat-webhook`, Authorization header = exactly the value of `REVENUECAT_WEBHOOK_AUTH`.
4. Put the **public** SDK keys in `.env` as `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Without them the Pro screen says Pro isn't available yet.

## 8. Admins, moderation and data

1. **Admins** (report review): in the SQL editor run `insert into admins (id) values ('<your user id>');`. Settings then shows "Review reports". Three upheld reports suspend an account (and ban its sign-in).
2. **Deletion follow-ups**: if any step of Delete account fails (for example RevenueCat was down), the user id lands in the `deletion_follow_ups` table. Check it weekly and finish those by hand; GDPR gives you 30 days.
3. **Clean-up jobs** (optional, Database › Cron): reported chats are kept 30 days and resolved reports 12 months, as the privacy policy says. Schedule daily:
   ```sql
   delete from report_evidence where expire_at < now();
   delete from reports where expire_at < now();
   delete from rate_limits where expire_at < now();
   ```
   Data exports in the `exports` bucket can be removed after 8 days from Storage (links last 7 days).
4. **Website**: the privacy policy, terms, help and account-deletion pages are in `site/` (static files). Host them free on Cloudflare Pages or Netlify (`site/_headers` sets security headers on both) and set `EXPO_PUBLIC_SITE_URL` to that address.

## Launch

See [STORE.md](STORE.md) for the legal pages, EAS builds, store listings, age ratings and privacy labels, and [SECURITY-REVIEW.md](SECURITY-REVIEW.md) for the pre-launch review.

## Run the app

### Demo account (no backend needed)

Development builds show **Try the demo account** on the Welcome screen. It signs in to a practice account with a finished profile, people to discover, three waiting requests and a chat with Leo, all served by a pretend backend on the phone (`src/lib/demo`). Nothing is sent anywhere, so it works before Supabase is set up. Some people match at once when you ask them (Sofia, Kostas), and chat partners answer after a moment.

- Settings › Delete account on the demo resets it; the next "Try the demo account" starts with onboarding.
- Store builds don't show the button. To offer it in a test build for others, build with `EXPO_PUBLIC_DEMO_MODE=1`.
- Pro can't be bought in the demo (RevenueCat isn't involved), and data export isn't available.

Native modules (Apple sign-in, notifications, RevenueCat) need a development build; Expo Go can't load them all:

```bash
npx expo run:ios       # on a Mac with Xcode
npx expo run:android   # with Android Studio
# or in the cloud:
npx eas-cli@latest build --profile development
```

## Tests

```bash
npm test                              # app unit tests
cd supabase && npm test               # server unit tests
cd supabase && npm run test:db        # database security rules (needs PostgreSQL 15+ installed locally)
cd supabase && npm run check:functions   # type-check the Edge Functions with Deno
```
