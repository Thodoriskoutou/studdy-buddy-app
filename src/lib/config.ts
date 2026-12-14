/**
 * Public app configuration, read from EXPO_PUBLIC_* variables at build time
 * (see .env.example). None of these are secrets: a native app is a public
 * OIDC client, and the Firebase config files are identifiers, not keys.
 */
function read(name: string, value: string | undefined): string {
  if (!value) {
    if (__DEV__) console.warn(`[config] ${name} is not set. Copy .env.example to .env and fill it in.`);
    return '';
  }
  return value;
}

export const config = {
  /** Logto tenant endpoint, e.g. https://abc123.logto.app (EU region tenant). */
  logtoEndpoint: read('EXPO_PUBLIC_LOGTO_ENDPOINT', process.env.EXPO_PUBLIC_LOGTO_ENDPOINT).replace(/\/+$/, ''),
  /** App ID of the Logto "Native" application. */
  logtoAppId: read('EXPO_PUBLIC_LOGTO_APP_ID', process.env.EXPO_PUBLIC_LOGTO_APP_ID),
  /** API resource indicator the access token is issued for. */
  logtoResource: process.env.EXPO_PUBLIC_LOGTO_API_RESOURCE || 'https://api.studybuddy.app',
  /** Cloud Functions region (security plan: europe-west1). */
  functionsRegion: process.env.EXPO_PUBLIC_FUNCTIONS_REGION || 'europe-west1',
  /** App Check debug token for simulators and dev builds only. */
  appCheckDebugToken: process.env.EXPO_PUBLIC_APP_CHECK_DEBUG_TOKEN || undefined,
  /** RevenueCat public SDK keys (Project settings › API keys). Empty = Pro can't be bought in this build. */
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '',
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || '',
  /** Where the privacy policy, terms and help pages are hosted (Firebase Hosting). */
  siteUrl: (process.env.EXPO_PUBLIC_SITE_URL || 'https://study-buddy.web.app').replace(/\/+$/, ''),
  /** Must match the redirect URI registered on the Logto application. */
  redirectUri: 'app.studybuddy://callback',
} as const;

export const logtoIssuer = () => `${config.logtoEndpoint}/oidc`;
