/**
 * Sign-in with Apple and Google through Logto.
 *
 * Phase 1 placeholder: no Logto tenant exists yet, so `signIn` only lets the
 * onboarding screens be tried. Phase 2 replaces the body with:
 *   1. Logto React Native SDK sign-in (system browser, PKCE) with the chosen connector.
 *   2. Get an access token for the API resource.
 *   3. Call the `exchangeToken` Cloud Function, which verifies it and returns a
 *      Firebase custom token; sign in to Firebase with it.
 * Tokens are stored only in expo-secure-store (security plan).
 */
export type Provider = 'apple' | 'google';

export async function signIn(_provider: Provider): Promise<{ isNewUser: boolean }> {
  return { isNewUser: true };
}
