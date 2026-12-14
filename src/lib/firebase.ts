import { getApp } from '@react-native-firebase/app';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider } from '@react-native-firebase/app-check';
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';

import { config } from './config';

/**
 * Firebase is configured natively from GoogleService-Info.plist and
 * google-services.json (see app.config.ts), so there is no JS config object.
 */

let appCheckReady: Promise<unknown> | null = null;

/** App Check: App Attest on iOS, Play Integrity on Android; debug provider in dev builds. */
export function initAppCheck() {
  if (appCheckReady) return appCheckReady;
  const provider = new ReactNativeFirebaseAppCheckProvider();
  provider.configure({
    apple: {
      provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback',
      debugToken: config.appCheckDebugToken,
    },
    android: {
      provider: __DEV__ ? 'debug' : 'playIntegrity',
      debugToken: config.appCheckDebugToken,
    },
  });
  appCheckReady = Promise.resolve(initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true }));
  return appCheckReady;
}

export const auth = () => getAuth();
export const db = () => getFirestore();
const functions = () => getFunctions(getApp(), config.functionsRegion);

/** Typed callable Cloud Functions. Shapes must match functions/src. */
export const callables = {
  exchangeToken: () => httpsCallable<{ accessToken: string }, { firebaseToken: string }>(functions(), 'exchangeToken'),
  completeOnboarding: () =>
    httpsCallable<CompleteOnboardingRequest, { age: number }>(functions(), 'completeOnboarding'),
};

export type CompleteOnboardingRequest = {
  firstName: string;
  birthdate: string;
  schoolType: string;
  school: string;
  programme: string;
  level: string;
  strong: string[];
  weak: string[];
  tags: string[];
};
