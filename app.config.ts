import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json with the Firebase config files. They are identifiers, not
 * secrets, but they are project-specific, so they stay out of git: put them in
 * the project root (or point the env vars at them, e.g. EAS file secrets).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: {
    ...config.ios,
    googleServicesFile: process.env.GOOGLE_SERVICES_PLIST ?? './GoogleService-Info.plist',
  },
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
