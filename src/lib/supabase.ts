import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { config } from './config';
import { isDemo } from './demo/mode';
import { demoFetch } from './demo/server';

/**
 * Session tokens live only in the keychain / keystore (expo-secure-store),
 * never in AsyncStorage. Secure storage keeps values small, so the session is
 * split into chunks.
 */
const CHUNK = 1800;

const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`));
    if (!count) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(`${key}.${i}`);
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(count));
  },
  async removeItem(key: string): Promise<void> {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    await SecureStore.deleteItemAsync(`${key}.n`);
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
};

const native = Platform.OS === 'ios' || Platform.OS === 'android';

/** Base address for Supabase requests (a placeholder until .env is filled in; the demo never goes online). */
export const supabaseUrl = config.supabaseUrl || 'https://not-configured.invalid';

/** fetch, or the on-device pretend server while the demo account is signed in. */
export const appFetch: typeof fetch = (input, init) => (isDemo() ? demoFetch(input, init) : fetch(input, init));

export const supabase = createClient(supabaseUrl, config.supabaseKey || 'not-configured', {
  global: { fetch: appFetch },
  auth: {
    storage: native ? secureStorage : undefined,
    persistSession: native,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

let uid: string | null = null;
const remember = (s: Session | null) => {
  uid = s?.user.id ?? null;
};
supabase.auth.onAuthStateChange((_event, session) => remember(session));

/** Loads the stored session (refreshing it if needed) and returns it. */
export async function loadSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  remember(data.session);
  return data.session;
}

/** Signed-in uid, or null. */
export function currentUid(): string | null {
  return uid;
}

// Refresh tokens only while the app is in the foreground (Supabase's advice for React Native).
if (native) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
