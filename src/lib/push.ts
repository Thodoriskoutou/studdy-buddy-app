import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
} from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';

import { callables } from './firebase';

const ASKED_KEY = 'studybuddy.push.asked';

/** Routes a notification may open. Anything else is ignored. */
export function safeRoute(route: unknown): string | null {
  if (typeof route !== 'string') return null;
  if (route === '/requests' || route === '/chats') return route;
  return /^\/(chat|match)\/[A-Za-z0-9_-]{3,300}$/.test(route) ? route : null;
}

async function granted(): Promise<boolean> {
  const status = await hasPermission(getMessaging());
  return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL;
}

async function register() {
  const token = await getToken(getMessaging());
  await callables.registerPushToken()({ token, platform: Platform.OS });
}

/** True once we've shown our own "get notified" prompt, so we never nag. */
export async function pushPromptSeen(): Promise<boolean> {
  return (await AsyncStorage.getItem(ASKED_KEY)) === '1';
}

/**
 * Asks for notification permission (separate opt-in, security plan "Consent")
 * and registers this device. Returns whether notifications are on.
 */
export async function enablePush(): Promise<boolean> {
  await AsyncStorage.setItem(ASKED_KEY, '1');
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) return false;
    } else {
      const status = await requestPermission(getMessaging());
      if (status !== AuthorizationStatus.AUTHORIZED && status !== AuthorizationStatus.PROVISIONAL) return false;
    }
    await register();
    return true;
  } catch {
    return false;
  }
}

/** On launch: if already allowed, refresh the token quietly. Returns an unsubscribe. */
export function syncPush(): () => void {
  granted()
    .then((ok) => (ok ? register() : undefined))
    .catch(() => {});
  return onTokenRefresh(getMessaging(), (token) => {
    callables.registerPushToken()({ token, platform: Platform.OS }).catch(() => {});
  });
}

/** Called before signing out so this phone stops getting that account's notifications. */
export async function disablePushForThisDevice() {
  try {
    const token = await getToken(getMessaging());
    await callables.removePushToken()({ token });
    await deleteToken(getMessaging());
  } catch {
    // Signing out must never fail because of push.
  }
}

/** Calls `open` with the route of a tapped notification (cold start or background). */
export function listenForOpens(open: (route: string) => void): () => void {
  getInitialNotification(getMessaging())
    .then((m) => {
      const r = safeRoute(m?.data?.route);
      if (r) open(r);
    })
    .catch(() => {});
  return onNotificationOpenedApp(getMessaging(), (m) => {
    const r = safeRoute(m.data?.route);
    if (r) open(r);
  });
}
