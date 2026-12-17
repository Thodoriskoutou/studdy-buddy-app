import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { config } from './config';
import { isDemo, loadDemoMode, setDemo } from './demo/mode';
import { demoSession } from './demo/server';
import { loadState } from './demo/store';
import { disablePushForThisDevice } from './push';
import { stopPurchases } from './purchases';
import { currentUid, loadSession, supabase } from './supabase';

export type Provider = 'apple' | 'google' | 'email' | 'demo';

/** Shown in Settings as "Signed in with …". */
export const PROVIDER_NAMES: Record<Provider, string> = { apple: 'Apple', google: 'Google', email: 'email', demo: 'the demo account' };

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
async function signInWithBrowser(provider: 'apple' | 'google') {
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
export async function signIn(provider: 'apple' | 'google'): Promise<{ isNewUser: boolean }> {
  if (provider === 'apple' && Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync())) {
    await signInWithAppleNative();
  } else {
    await signInWithBrowser(provider);
  }
  return finishSignIn(provider);
}

async function finishSignIn(provider: Provider): Promise<{ isNewUser: boolean }> {
  await loadSession();
  // Only for "Signed in with …" in Settings.
  await AsyncStorage.setItem(PROVIDER_KEY, provider).catch(() => {});
  return { isNewUser: !(await hasFinishedOnboarding()) };
}

/** Why an email sign-in failed, in words the Welcome screen can show. */
export class EmailAuthError extends Error {
  constructor(
    readonly reason: 'wrong-password' | 'not-confirmed' | 'exists' | 'weak-password' | 'invalid-email' | 'not-configured' | 'network',
    message: string,
  ) {
    super(message);
  }
}

function emailError(e: { message?: string; code?: string; status?: number } | null): EmailAuthError {
  const code = e?.code ?? '';
  const msg = (e?.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return new EmailAuthError('wrong-password', 'Wrong email or password.');
  if (code === 'email_not_confirmed' || msg.includes('not confirmed'))
    return new EmailAuthError('not-confirmed', 'Confirm your email first: open the link we sent you, then sign in.');
  if (code === 'user_already_exists' || msg.includes('already registered'))
    return new EmailAuthError('exists', 'There’s already an account with this email. Sign in instead.');
  if (code === 'weak_password' || msg.includes('password should'))
    return new EmailAuthError('weak-password', 'Choose a longer password (at least 8 characters).');
  if (code === 'email_address_invalid' || msg.includes('invalid format') || msg.includes('email address'))
    return new EmailAuthError('invalid-email', 'That email address doesn’t look right.');
  return new EmailAuthError('network', 'We couldn’t sign you in. Check your connection and try again.');
}

function requireBackend() {
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new EmailAuthError('not-configured', 'Sign-in isn’t set up in this build yet (no Supabase address). Use the demo account for now.');
  }
}

/** Sign in with an email and password (Supabase Auth, Email provider). */
export async function signInWithEmail(email: string, password: string): Promise<{ isNewUser: boolean }> {
  requireBackend();
  await setDemo(false);
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw emailError(error);
  return finishSignIn('email');
}

/**
 * Creates an email account. If the Supabase project asks for email
 * confirmation, there is no session yet and the person must open the link
 * first: `needsConfirmation` is then true.
 */
export async function signUpWithEmail(email: string, password: string): Promise<{ isNewUser: boolean; needsConfirmation: boolean }> {
  requireBackend();
  if (password.length < 8) throw new EmailAuthError('weak-password', 'Choose a longer password (at least 8 characters).');
  await setDemo(false);
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: config.redirectUri } });
  if (error) throw emailError(error);
  // Supabase hides whether the email exists; an existing address comes back with no identities.
  if (data.user && data.user.identities?.length === 0) throw emailError({ code: 'user_already_exists' });
  if (!data.session) return { isNewUser: true, needsConfirmation: true };
  return { ...(await finishSignIn('email')), needsConfirmation: false };
}

/** Sends a password reset email. */
export async function resetPassword(email: string) {
  requireBackend();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: config.redirectUri });
  if (error) throw emailError(error);
}

/**
 * Signs in to the demo account: a ready-made profile, people to discover,
 * requests and a chat, all served by a pretend backend on the phone. Nothing
 * is sent anywhere. Only offered where demoAvailable is true.
 */
export async function signInDemo(): Promise<{ isNewUser: boolean }> {
  await setDemo(true);
  await loadState();
  const s = demoSession();
  const { error } = await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
  if (error) {
    await setDemo(false);
    throw error;
  }
  return finishSignIn('demo');
}

/** On launch: reuse the stored session (refreshed if needed). */
export async function restoreSession(): Promise<'signedOut' | 'onboarding' | 'ready'> {
  await loadDemoMode();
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
  if (isDemo()) await setDemo(false);
}

/** The profile exists only once completeOnboarding has passed the server checks. */
async function hasFinishedOnboarding() {
  const uid = currentUid();
  if (!uid) return false;
  const { data } = await supabase.from('profiles').select('id').eq('id', uid).maybeSingle();
  return !!data;
}
