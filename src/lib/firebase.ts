import { getApp } from '@react-native-firebase/app';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider } from '@react-native-firebase/app-check';
import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { getStorage } from '@react-native-firebase/storage';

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

/** Signed-in uid, or null (also null where native Firebase isn't available, e.g. static web render). */
export function currentUid(): string | null {
  try {
    return getAuth().currentUser?.uid ?? null;
  } catch {
    return null;
  }
}
export const storage = () => getStorage();
const functions = () => getFunctions(getApp(), config.functionsRegion);

/** Typed callable Cloud Functions. Shapes must match functions/src. */
export const callables = {
  exchangeToken: () => httpsCallable<{ accessToken: string }, { firebaseToken: string }>(functions(), 'exchangeToken'),
  completeOnboarding: () =>
    httpsCallable<CompleteOnboardingRequest, { age: number }>(functions(), 'completeOnboarding'),
  updateProfile: () => httpsCallable<ProfileEdit, { ok: true }>(functions(), 'updateProfile'),
  setPhotos: () => httpsCallable<{ order: string[] }, { removed: number }>(functions(), 'setPhotos'),
  photoUrls: () => httpsCallable<{ uid?: string }, { photos: SignedPhoto[]; expiresAt: number }>(functions(), 'photoUrls'),
  updateLocation: () => httpsCallable<{ lat: number; lng: number }, { updated: boolean }>(functions(), 'updateLocation'),
  discoverFeed: () => httpsCallable<{ filters: Filters }, { cards: DiscoverCard[]; filters: Filters }>(functions(), 'discoverFeed'),
};

export type SignedPhoto = { id: string; url: string };

export type ProfileEdit = Omit<CompleteOnboardingRequest, 'birthdate'> & { bio: string };

/** Mirrors Filters in functions/src/discover.ts. */
export type Filters = {
  maxKm: number | null;
  includeOnline: boolean;
  schoolTypes: string[];
  learn: string | null;
};

export type SwapFit = { score: number; theyTeachMe: string[]; iTeachThem: string[]; sharedTags: string[] };

/** One Discover card, as returned by discoverFeed. Distance is already rounded on the server. */
export type DiscoverCard = {
  uid: string;
  firstName: string;
  age: number;
  schoolType: string;
  school: string;
  programme: string;
  level: string;
  bio: string;
  strong: string[];
  weak: string[];
  tags: string[];
  photos: SignedPhoto[];
  photoCount: number;
  fit: SwapFit;
  distance: string | null;
  online: boolean;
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
