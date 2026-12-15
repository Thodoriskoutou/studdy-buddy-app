import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.config.ts runs in Node; the app's TypeScript setup has no Node types.
declare function require(name: 'fs'): { existsSync(path: string): boolean };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync } = require('fs');

/**
 * Extends app.json with values that differ per setup:
 * - EAS_PROJECT_ID: the EAS project id, which Expo push tokens are issued for.
 * - GOOGLE_SERVICES_JSON: Android push goes through Firebase Cloud Messaging,
 *   which needs google-services.json from a (free) Firebase project used only
 *   for FCM. It is an identifier, not a secret, but project-specific, so it
 *   stays out of git. Without it the app still builds; Android push is off.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
  return {
    ...(config as ExpoConfig),
    android: {
      ...config.android,
      ...(existsSync(googleServicesFile) ? { googleServicesFile } : {}),
    },
    extra: {
      ...config.extra,
      eas: { ...config.extra?.eas, projectId: process.env.EAS_PROJECT_ID ?? config.extra?.eas?.projectId },
    },
  };
};
