import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Demo mode: the whole app runs against a pretend backend on the phone
 * (see server.ts), so every screen can be tried without Supabase. It is
 * offered in development builds, or in any build made with
 * EXPO_PUBLIC_DEMO_MODE=1 (e.g. a preview build for testers). Store builds
 * leave that unset, so the "Try the demo" button never shows there.
 */
export const demoAvailable = __DEV__ || process.env.EXPO_PUBLIC_DEMO_MODE === '1';

const KEY = 'studybuddy.demo';
let on = false;

export function isDemo(): boolean {
  return on;
}

export async function setDemo(value: boolean) {
  on = value && demoAvailable;
  if (on) await AsyncStorage.setItem(KEY, '1').catch(() => {});
  else await AsyncStorage.removeItem(KEY).catch(() => {});
}

/** On launch: was the demo account signed in last time? */
export async function loadDemoMode(): Promise<boolean> {
  on = demoAvailable && (await AsyncStorage.getItem(KEY).catch(() => null)) === '1';
  return on;
}
