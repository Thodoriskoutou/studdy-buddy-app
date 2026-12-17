import { useEffect, useState } from 'react';

import { callables, currentUid, supabase } from '@/lib/backend';
import { useLive } from '@/lib/live';

const millis = (iso: string | null | undefined) => (iso ? Date.parse(iso) : 0);

/** Number of pending requests to me, for the tab badge (refreshed every minute and on new matches). */
export function useRequestCount(): number {
  const uid = currentUid();
  const { value } = useLive<number>(
    [{ table: 'matches' }],
    async () => {
      const { data, error } = await supabase.rpc('pending_request_count');
      if (error) throw error;
      return data as number;
    },
    [uid],
    0,
    !!uid,
    60_000,
  );
  return value;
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
  const { value, loading } = useLive<MatchRow[]>(
    [{ table: 'matches' }],
    async () => {
      const { data, error } = await supabase
        .from('matches')
        .select('id, member_a, member_b, swap, last_message, last_activity_at, read')
        .eq('status', 'active')
        .or(`member_a.eq.${uid},member_b.eq.${uid}`)
        .order('last_activity_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data.map((d) => {
        const last = d.last_message ?? null;
        const lastAt = millis(d.last_activity_at);
        return {
          id: d.id,
          other: d.member_a === uid ? d.member_b : d.member_a,
          learns: d.swap?.[uid!]?.learns ?? [],
          teaches: d.swap?.[uid!]?.teaches ?? [],
          lastMessage: last,
          lastActivityAt: lastAt,
          unread: !!last && last.sender !== uid && lastAt > millis(d.read?.[uid!]),
        };
      });
    },
    [uid],
    [],
    !!uid,
  );
  return { rows: value, loading };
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
        const { data: d } = await supabase.from('profiles').select('first_name, age, programme').eq('id', uid).maybeSingle();
        if (!d) return;
        let photo: string | null = null;
        try {
          const { data } = await callables.photoUrls()({ uid });
          photo = data.photos[0]?.url ?? null;
        } catch {
          photo = null;
        }
        const p: Partner = { uid, firstName: d.first_name, age: d.age, programme: d.programme, photo };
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
  // Loaded elsewhere (e.g. the Chats list) after this screen first rendered: use that copy.
  if (partner?.uid === uid) return partner;
  return cached?.partner ?? null;
}
