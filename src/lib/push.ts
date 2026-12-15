import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { callables } from './backend';

const ASKED_KEY = 'studybuddy.push.asked';

/** Routes a notification may open. Anything else is ignored. */
export function safeRoute(route: unknown): string | null {
  if (typeof route !== 'string') return null;
  if (route === '/requests' || route === '/chats') return route;
  return /^\/(chat|match)\/[A-Za-z0-9_-]{3,300}$/.test(route) ? route : null;
}

async function granted(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

/** The Expo push token for this install (Expo's push service delivers through APNs and FCM). */
async function expoToken(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return data;
}

async function register() {
  await callables.registerPushToken()({ token: await expoToken(), platform: Platform.OS });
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
    if (Platform.OS === 'android') {
      // Android 13+ only shows the permission prompt once a channel exists.
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Requests and messages',
        importance: AndroidImportance.HIGH,
      });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return false;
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
  const sub = Notifications.addPushTokenListener(() => {
    // The device token changed; the Expo token may have too.
    register().catch(() => {});
  });
  return () => sub.remove();
}

/** Called before signing out so this phone stops getting that account's notifications. */
export async function disablePushForThisDevice() {
  try {
    if (!(await granted())) return;
    await callables.removePushToken()({ token: await expoToken() });
  } catch {
    // Signing out must never fail because of push.
  }
}

/** Calls `open` with the route of a tapped notification (cold start or background). */
export function listenForOpens(open: (route: string) => void): () => void {
  const last = Notifications.getLastNotificationResponse();
  const first = safeRoute(last?.notification.request.content.data?.route);
  if (first) {
    open(first);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const r = safeRoute(response.notification.request.content.data?.route);
    if (r) open(r);
  });
  return () => sub.remove();
}
