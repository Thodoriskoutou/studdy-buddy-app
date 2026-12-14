import { doc, onSnapshot, type Timestamp } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { currentUid, db } from '@/lib/firebase';

export type ProState = { pro: boolean; expiresAt: number | null; loading: boolean };

/** Live Pro status from entitlements/{uid} (written only by the server). */
export function useIsPro(): ProState {
  const uid = currentUid();
  const [state, setState] = useState<ProState>({ pro: false, expiresAt: null, loading: !!uid });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), 'entitlements', uid),
      (s) => {
        const d = s.data();
        const exp = (d?.expiresAt as Timestamp | null | undefined)?.toMillis() ?? null;
        setState({ pro: d?.pro === true && (exp === null || exp > Date.now()), expiresAt: exp, loading: false });
      },
      () => setState({ pro: false, expiresAt: null, loading: false }),
    );
  }, [uid]);
  return state;
}
