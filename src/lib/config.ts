/**
 * Public app configuration, read from EXPO_PUBLIC_* variables at build time
 * (see .env.example). None of these are secrets: the Supabase publishable
 * key is meant to ship in apps, and row level security protects the data.
 */
function read(name: string, value: string | undefined): string {
  if (!value) {
    if (__DEV__) console.warn(`[config] ${name} is not set. Copy .env.example to .env and fill it in.`);
    return '';
  }
  return value;
}

export const config = {
  /** Supabase project URL, e.g. https://abcdefgh.supabase.co (Project settings › API). */
  supabaseUrl: read('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL).replace(/\/+$/, ''),
  /** The project's publishable (anon) key. Public by design: row level security protects the data. */
  supabaseKey: read('EXPO_PUBLIC_SUPABASE_KEY', process.env.EXPO_PUBLIC_SUPABASE_KEY),
  /** RevenueCat public SDK keys (Project settings › API keys). Empty = Pro can't be bought in this build. */
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '',
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '',
  /** Where the privacy policy, terms and help pages are hosted. */
  siteUrl: (process.env.EXPO_PUBLIC_SITE_URL || 'https://study-buddy.pages.dev').replace(/\/+$/, ''),
  /** Where sign-in returns to. Must be in Supabase › Authentication › URL Configuration › Redirect URLs. */
  redirectUri: 'app.studybuddy://callback',
} as const;
