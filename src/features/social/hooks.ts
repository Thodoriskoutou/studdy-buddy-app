import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Timestamp,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { callables, currentUid, db } from '@/lib/firebase';

type Ts = Timestamp | null | undefined;
const millis = (t: Ts) => (t ? t.toMillis() : 0);

/** Live number of pending requests to me, for the tab badge. */
export function useRequestCount(): number {
  const uid = currentUid();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db(), 'requests'), where('to', '==', uid), where('status', '==', 'pending'), limit(99));
    return onSnapshot(q, (s) => setCount(s.size), () => {});
  }, [uid]);
  return count;
}

export type MatchRow = {
  id: string;
  other: string;
  learns: string[];
  teaches: string[];
  lastMessage: { text: string; sender: string; kind: string } | null;
  lastActivityAt: number;
  unread: boolean;
};

/** My active chats, newest first, with an unread flag. */
export function useMatches(): { rows: MatchRow[]; loading: boolean } {
  const uid = currentUid();
  const [state, setState] = useState<{ rows: MatchRow[]; loading: boolean }>({ rows: [], loading: !!uid });
  useEffect(() => {
    if (!uid) return;
    const q = query(
      collection(db(), 'matches'),
      where('members', 'array-contains', uid),
      where('status', '==', 'active'),
      orderBy('lastActivityAt', 'desc'),
      limit(100),
    );
    return onSnapshot(
      q,
      (s) =>
        setState({
          loading: false,
          rows: s.docs.map((d) => {
            const data = d.data();
            const other = (data.members as string[]).find((m) => m !== uid) ?? '';
            const last = data.lastMessage ?? null;
            const lastAt = millis(data.lastActivityAt);
            return {
              id: d.id,
              other,
              learns: data.swap?.[uid]?.learns ?? [],
              teaches: data.swap?.[uid]?.teaches ?? [],
              lastMessage: last,
              lastActivityAt: lastAt,
              unread: !!last && last.sender !== uid && lastAt > millis(data.read?.[uid]),
            };
          }),
        }),
      () => setState((p) => ({ ...p, loading: false })),
    );
  }, [uid]);
  return state;
}

export function useUnreadChats(): number {
  return useMatches().rows.filter((r) => r.unread).length;
}

export type Partner = { uid: string; firstName: string; age: number; programme: string; photo: string | null };

const partnerCache = new Map<string, { partner: Partner; until: number }>();

/** Name and main photo of someone I'm matched with (rules allow it while the match is active). */
export function usePartner(uid: string | undefined): Partner | null {
  const cached = uid ? partnerCache.get(uid) : undefined;
  const [partner, setPartner] = useState<Partner | null>(cached?.partner ?? null);
  useEffect(() => {
    if (!uid) return;
    const hit = partnerCache.get(uid);
    if (hit && hit.until > Date.now()) return;
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db(), 'profiles', uid));
        const d = snap.data();
        if (!d) return;
        let photo: string | null = null;
        try {
          const { data } = await callables.photoUrls()({ uid });
          photo = data.photos[0]?.url ?? null;
        } catch {
          photo = null;
        }
        const p: Partner = { uid, firstName: d.firstName, age: d.age, programme: d.programme, photo };
        partnerCache.set(uid, { partner: p, until: Date.now() + 10 * 60_000 });
        if (alive) setPartner(p);
      } catch {
        // Not matched any more, or offline: the row shows a placeholder.
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid]);
  return partner;
}
