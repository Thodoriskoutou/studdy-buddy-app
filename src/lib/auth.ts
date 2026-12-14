import AsyncStorage from '@react-native-async-storage/async-storage';
import { onAuthStateChanged, signInWithCustomToken, signOut as firebaseSignOut } from '@react-native-firebase/auth';
import { doc, getDoc } from '@react-native-firebase/firestore';

import { auth, callables, db, initAppCheck } from './firebase';
import { getAccessToken, signInWithLogto, signOutOfLogto, type LogtoProvider } from './logto';
import { disablePushForThisDevice } from './push';
import { stopPurchases } from './purchases';

export type Provider = LogtoProvider;

const PROVIDER_KEY = 'studybuddy.signInProvider';
export async function lastProvider(): Promise<Provider | null> {
  return ((await AsyncStorage.getItem(PROVIDER_KEY).catch(() => null)) as Provider | null) ?? null;
}
export { SignInCancelled } from './logto';

/**
 * Sign-in flow (security plan, "Sign-in: Logto and the Firebase bridge"):
 *   1. Logto sign-in with Apple or Google (PKCE, system browser).
 *   2. Send the API access token to the `exchangeToken` Cloud Function.
 *   3. It verifies the token and returns a Firebase custom token (uid = Logto `sub`).
 *   4. Sign in to Firebase with it; Firestore rules then check request.auth.uid.
 */
export async function signIn(provider: Provider): Promise<{ isNewUser: boolean }> {
  await initAppCheck();
  const accessToken = await signInWithLogto(provider);
  await bridgeToFirebase(accessToken);
  // Only for "Signed in with Apple/Google" in Settings.
  await AsyncStorage.setItem(PROVIDER_KEY, provider).catch(() => {});
  return { isNewUser: !(await hasFinishedOnboarding()) };
}

async function bridgeToFirebase(accessToken: string) {
  const { data } = await callables.exchangeToken()({ accessToken });
  await signInWithCustomToken(auth(), data.firebaseToken);
}

/** On launch: reuse the Firebase session, or rebuild it from the stored Logto refresh token. */
export async function restoreSession(): Promise<'signedOut' | 'onboarding' | 'ready'> {
  await initAppCheck();
  if (!auth().currentUser) {
    await waitForFirstAuthState();
  }
  if (!auth().currentUser) {
    const accessToken = await getAccessToken();
    if (!accessToken) return 'signedOut';
    try {
      await bridgeToFirebase(accessToken);
    } catch {
      return 'signedOut';
    }
  }
  return (await hasFinishedOnboarding()) ? 'ready' : 'onboarding';
}

export async function signOut() {
  if (auth().currentUser) await disablePushForThisDevice().catch(() => {});
  await stopPurchases();
  await AsyncStorage.removeItem(PROVIDER_KEY).catch(() => {});
  await signOutOfLogto();
  if (auth().currentUser) await firebaseSignOut(auth());
}

/** `profiles/{uid}` exists only once completeOnboarding has passed the server checks. */
async function hasFinishedOnboarding() {
  const uid = auth().currentUser?.uid;
  if (!uid) return false;
  const snap = await getDoc(doc(db(), 'profiles', uid));
  return snap.exists();
}

function waitForFirstAuthState() {
  return new Promise<void>((resolve) => {
    const unsubscribe = onAuthStateChanged(auth(), () => {
      unsubscribe();
      resolve();
    });
  });
}
