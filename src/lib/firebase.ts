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
  sendRequest: () =>
    httpsCallable<{ to: string }, { status: 'sent' } | { status: 'matched'; matchId: string }>(functions(), 'sendRequest'),
  listRequests: () => httpsCallable<Record<string, never>, RequestList>(functions(), 'listRequests'),
  revealRequest: () => httpsCallable<{ id: string }, { card: DiscoverCard }>(functions(), 'revealRequest'),
  respondToRequest: () =>
    httpsCallable<{ from: string; accept: boolean }, { matchId: string | null }>(functions(), 'respondToRequest'),
  sendMessage: () => httpsCallable<{ matchId: string; text: string }, { id: string }>(functions(), 'sendMessage'),
  proposeSession: () =>
    httpsCallable<{ matchId: string; at: string; place: string; learn: string; teach: string }, { id: string }>(
      functions(),
      'proposeSession',
    ),
  answerSession: () =>
    httpsCallable<{ matchId: string; messageId: string; accept: boolean }, { ok: true }>(functions(), 'answerSession'),
  registerPushToken: () => httpsCallable<{ token: string; platform: string }, { ok: true }>(functions(), 'registerPushToken'),
  removePushToken: () => httpsCallable<{ token: string }, { ok: true }>(functions(), 'removePushToken'),
  syncPro: () => httpsCallable<Record<string, never>, { pro: boolean }>(functions(), 'syncPro'),
  startBoost: () => httpsCallable<Record<string, never>, { boostUntil: number; nextAt: number }>(functions(), 'startBoost'),
  undoSkip: () => httpsCallable<Record<string, never>, { card: DiscoverCard | null }>(functions(), 'undoSkip'),
  setPaused: () => httpsCallable<{ paused: boolean }, { paused: boolean }>(functions(), 'setPaused'),
  listBlocked: () =>
    httpsCallable<Record<string, never>, { people: { uid: string; firstName: string; at: number | null }[] }>(
      functions(),
      'listBlocked',
    ),
  requestExport: () =>
    httpsCallable<Record<string, never>, { url: string; expiresAt: number; bytes: number }>(functions(), 'requestExport'),
  deleteAccount: () => httpsCallable<{ confirm: true }, { deleted: true }>(functions(), 'deleteAccount'),
  adminDeleteAccount: () => httpsCallable<{ uid: string }, { deleted: true }>(functions(), 'adminDeleteAccount'),
  listReports: () => httpsCallable<Record<string, never>, { reports: ReportItem[] }>(functions(), 'listReports'),
  resolveReport: () =>
    httpsCallable<{ id: string; uphold: boolean }, { suspended: boolean; upheld?: number }>(functions(), 'resolveReport'),
};

/** One open report in the admin review queue. */
export type ReportItem = {
  id: string;
  reason: string;
  details: string;
  createdAt: number | null;
  reported: { uid: string; firstName: string; bio: string; upheld: number };
  messages: { from: 'reporter' | 'reported'; kind: string; text: string | null; at: string | null }[];
};

/** A request you can't see yet: only what you'd swap and the school type. */
export type LockedRequest = { id: string; learn: string[]; teach: string[]; schoolType: string };

export type RequestList = {
  revealed: DiscoverCard[];
  locked: LockedRequest[];
  total: number;
  pro: boolean;
  freeRevealAvailable: boolean;
};

export type SignedPhoto = { id: string; url: string };

export type ProfileEdit = Omit<CompleteOnboardingRequest, 'birthdate'> & { bio: string };

/** Mirrors Filters in functions/src/discover.ts. */
export type Filters = {
  maxKm: number | null;
  includeOnline: boolean;
  schoolTypes: string[];
  learn: string | null;
  /** Pro only; the server ignores these without Pro. */
  course?: string | null;
  levels?: string[];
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
  /** They already asked to study with you. */
  wantsYou?: boolean;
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
