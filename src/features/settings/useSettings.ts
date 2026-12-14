import { doc, onSnapshot, updateDoc } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { currentUid, db } from '@/lib/firebase';

export type UserSettings = { push: boolean; paused: boolean };

/** Live users/{uid}.settings (the owner may change only this map). */
export function useUserSettings(): UserSettings | null {
  const uid = currentUid();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), 'users', uid),
      (s) => {
        const d = s.data()?.settings ?? {};
        setSettings({ push: d.push !== false, paused: d.paused === true });
      },
      () => {},
    );
  }, [uid]);
  return settings;
}

/** Push on/off for this account. The server checks it before every notification. */
export async function setPushSetting(on: boolean) {
  const uid = currentUid();
  if (!uid) return;
  await updateDoc(doc(db(), 'users', uid), { 'settings.push': on });
}

/** Admins are listed by hand in admins/{uid}; the app only checks its own entry. */
export function useIsAdmin(): boolean {
  const uid = currentUid();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), 'admins', uid),
      (s) => setAdmin(s.exists()),
      () => setAdmin(false),
    );
  }, [uid]);
  return admin;
}
