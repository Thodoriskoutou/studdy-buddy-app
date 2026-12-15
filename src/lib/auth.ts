import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { config } from './config';
import { disablePushForThisDevice } from './push';
import { stopPurchases } from './purchases';
import { currentUid, loadSession, supabase } from './supabase';

export type Provider = 'apple' | 'google';

const PROVIDER_KEY = 'studybuddy.signInProvider';
export async function lastProvider(): Promise<Provider | null> {
  return ((await AsyncStorage.getItem(PROVIDER_KEY).catch(() => null)) as Provider | null) ?? null;
}

export class SignInCancelled extends Error {
  constructor() {
    super('Sign-in was cancelled');
  }
}

/** Native Sign in with Apple on iPhone: the identity token goes straight to Supabase Auth. */
async function signInWithAppleNative() {
  // Apple gets a hash of the nonce, Supabase the nonce itself, so a token can't be replayed.
  const nonce = randomUUID();
  const hashed = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({ requestedScopes: [], nonce: hashed });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    throw e;
  }
  if (!credential.identityToken) throw new Error('Sign-in failed');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
  if (error) throw error;
}

/** Google (and Apple on Android): Supabase's sign-in page in the system browser, with PKCE. */
async function signInWithBrowser(provider: Provider) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: config.redirectUri, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw error ?? new Error('Sign-in failed');
  const result = await WebBrowser.openAuthSessionAsync(data.url, config.redirectUri);
  if (result.type === 'cancel' || result.type === 'dismiss') throw new SignInCancelled();
  if (result.type !== 'success') throw new Error('Sign-in failed');
  const params = new URL(result.url).searchParams;
  const code = params.get('code');
  if (!code) {
    if (params.get('error') === 'access_denied') throw new SignInCancelled();
    throw new Error(params.get('error_description') ?? 'Sign-in failed');
  }
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}

/**
 * Sign-in flow (security plan, "Sign-in"): Supabase Auth with Apple or Google.
 * The session is kept in the keychain / keystore; row level security and the
 * api function check the user from its access token.
 */
export async function signIn(provider: Provider): Promise<{ isNewUser: boolean }> {
  if (provider === 'apple' && Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync())) {
    await signInWithAppleNative();
  } else {
    await signInWithBrowser(provider);
  }
  await loadSession();
  // Only for "Signed in with Apple/Google" in Settings.
  await AsyncStorage.setItem(PROVIDER_KEY, provider).catch(() => {});
  return { isNewUser: !(await hasFinishedOnboarding()) };
}

/** On launch: reuse the stored session (refreshed if needed). */
export async function restoreSession(): Promise<'signedOut' | 'onboarding' | 'ready'> {
  const session = await loadSession().catch(() => null);
  if (!session) return 'signedOut';
  // A suspended or deleted account is refused by the server; offline is fine.
  const { error } = await supabase.auth.getUser();
  if (error?.status && error.status >= 400 && error.status < 500) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return 'signedOut';
  }
  return (await hasFinishedOnboarding()) ? 'ready' : 'onboarding';
}

export async function signOut() {
  if (currentUid()) await disablePushForThisDevice().catch(() => {});
  await stopPurchases();
  await AsyncStorage.removeItem(PROVIDER_KEY).catch(() => {});
  // Ends this device's session on the server too; the local copy is removed regardless.
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}

/** The profile exists only once completeOnboarding has passed the server checks. */
async function hasFinishedOnboarding() {
  const uid = currentUid();
  if (!uid) return false;
  const { data } = await supabase.from('profiles').select('id').eq('id', uid).maybeSingle();
  return !!data;
}
