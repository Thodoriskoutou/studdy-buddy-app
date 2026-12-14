import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

/** Settings › Haptics. Cached in memory so every tap doesn't read storage. */
const KEY = 'studybuddy.haptics';
let enabled = true;
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === '0') enabled = false;
  })
  .catch(() => {});

export const hapticsEnabled = () => enabled;

export async function setHapticsEnabled(on: boolean) {
  enabled = on;
  await AsyncStorage.setItem(KEY, on ? '1' : '0');
}

export const haptics = {
  light: () => {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  selection: () => {
    if (enabled) Haptics.selectionAsync().catch(() => {});
  },
  success: () => {
    if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
};
