import {
  AuthRequest,
  CodeChallengeMethod,
  exchangeCodeAsync,
  fetchDiscoveryAsync,
  Prompt,
  refreshAsync,
  ResponseType,
  revokeAsync,
  type DiscoveryDocument,
} from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';

import { config, logtoIssuer } from './config';

/**
 * Sign-in with Logto (Apple or Google) using standard OpenID Connect with PKCE
 * in the system browser. Logto is a regular OIDC provider, so expo-auth-session
 * is enough and avoids waiting on the Logto React Native SDK for each Expo SDK.
 *
 * Tokens live only in the keychain / keystore (expo-secure-store), never in
 * AsyncStorage. The access token is a JWT for our API resource; the
 * `exchangeToken` Cloud Function verifies it and returns a Firebase token.
 */

export type LogtoProvider = 'apple' | 'google';

const KEY_REFRESH = 'studybuddy.logto.refresh';
const SCOPES = ['openid', 'offline_access', 'profile'];

let discovery: DiscoveryDocument | null = null;
let accessToken: { token: string; expiresAt: number } | null = null;

async function getDiscovery() {
  if (!discovery) discovery = await fetchDiscoveryAsync(logtoIssuer());
  return discovery;
}

export class SignInCancelled extends Error {
  constructor() {
    super('Sign-in was cancelled');
  }
}

/** Opens Logto straight at the Apple or Google connector and returns an API access token. */
export async function signInWithLogto(provider: LogtoProvider): Promise<string> {
  const disc = await getDiscovery();
  const request = new AuthRequest({
    clientId: config.logtoAppId,
    redirectUri: config.redirectUri,
    responseType: ResponseType.Code,
    scopes: SCOPES,
    usePKCE: true,
    codeChallengeMethod: CodeChallengeMethod.S256,
    prompt: Prompt.Consent, // Logto issues a refresh token only with consent + offline_access
    extraParams: {
      resource: config.logtoResource,
      // Skip Logto's own sign-in page and go straight to Apple or Google.
      direct_sign_in: `social:${provider}`,
    },
  });
  const result = await request.promptAsync(disc);
  if (result.type === 'cancel' || result.type === 'dismiss') throw new SignInCancelled();
  if (result.type !== 'success') {
    throw new Error(result.type === 'error' ? (result.error?.message ?? 'Sign-in failed') : 'Sign-in failed');
  }

  const tokens = await exchangeCodeAsync(
    {
      clientId: config.logtoAppId,
      code: result.params.code,
      redirectUri: config.redirectUri,
      extraParams: { code_verifier: request.codeVerifier ?? '', resource: config.logtoResource },
    },
    disc,
  );
  if (tokens.refreshToken) await SecureStore.setItemAsync(KEY_REFRESH, tokens.refreshToken);
  remember(tokens.accessToken, tokens.expiresIn);
  return tokens.accessToken;
}

/** A fresh API access token from the stored refresh token, or null if signed out. */
export async function getAccessToken(): Promise<string | null> {
  if (accessToken && accessToken.expiresAt - 60_000 > Date.now()) return accessToken.token;
  const refreshToken = await SecureStore.getItemAsync(KEY_REFRESH);
  if (!refreshToken) return null;
  try {
    const disc = await getDiscovery();
    const tokens = await refreshAsync(
      { clientId: config.logtoAppId, refreshToken, scopes: SCOPES, extraParams: { resource: config.logtoResource } },
      disc,
    );
    // Refresh-token rotation: Logto returns a new one each time.
    if (tokens.refreshToken) await SecureStore.setItemAsync(KEY_REFRESH, tokens.refreshToken);
    remember(tokens.accessToken, tokens.expiresIn);
    return tokens.accessToken;
  } catch {
    await clearLogto();
    return null;
  }
}

/** Revokes the refresh token at Logto and forgets everything on the device. */
export async function signOutOfLogto() {
  const refreshToken = await SecureStore.getItemAsync(KEY_REFRESH);
  if (refreshToken) {
    try {
      const disc = await getDiscovery();
      if (disc.revocationEndpoint) {
        await revokeAsync({ clientId: config.logtoAppId, token: refreshToken, tokenTypeHint: undefined }, disc);
      }
    } catch {
      // Revocation is best effort; the local copy is deleted regardless.
    }
  }
  await clearLogto();
}

async function clearLogto() {
  accessToken = null;
  await SecureStore.deleteItemAsync(KEY_REFRESH);
}

function remember(token: string, expiresIn?: number) {
  accessToken = { token, expiresAt: Date.now() + (expiresIn ?? 3600) * 1000 };
}
