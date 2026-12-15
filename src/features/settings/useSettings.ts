import { useEffect, useState } from 'react';

import { currentUid, supabase } from '@/lib/backend';
import { useLive } from '@/lib/live';

export type UserSettings = { push: boolean; paused: boolean };

/** Live account settings (changed only through set_push_setting and setPaused). */
export function useUserSettings(): UserSettings | null {
  const uid = currentUid();
  const { value } = useLive<UserSettings | null>(
    [{ table: 'accounts', filter: `id=eq.${uid}` }],
    async () => {
      const { data, error } = await supabase.from('accounts').select('settings').eq('id', uid!).maybeSingle();
      if (error) throw error;
      const s = data?.settings ?? {};
      return { push: s.push !== false, paused: s.paused === true };
    },
    [uid],
    null,
    !!uid,
  );
  return value;
}

/** Push on/off for this account. The server checks it before every notification. */
export async function setPushSetting(on: boolean) {
  if (!currentUid()) return;
  const { error } = await supabase.rpc('set_push_setting', { enabled: on });
  if (error) throw error;
}

/** Admins are listed by hand in the admins table; the app only checks its own entry. */
export function useIsAdmin(): boolean {
  const uid = currentUid();
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    Promise.resolve(supabase.from('admins').select('id').eq('id', uid).maybeSingle())
      .then(({ data }) => alive && setAdmin(!!data))
      .catch(() => alive && setAdmin(false));
    return () => {
      alive = false;
    };
  }, [uid]);
  return admin;
}
