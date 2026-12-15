import { currentUid, supabase } from '@/lib/backend';
import { useLive } from '@/lib/live';

export type ProState = { pro: boolean; expiresAt: number | null; loading: boolean };

/** Live Pro status from entitlements (written only by the server). */
export function useIsPro(): ProState {
  const uid = currentUid();
  const { value, loading } = useLive<{ pro: boolean; expiresAt: number | null }>(
    [{ table: 'entitlements', filter: `id=eq.${uid}` }],
    async () => {
      const { data: d, error } = await supabase.from('entitlements').select('pro, expires_at').eq('id', uid!).maybeSingle();
      if (error) throw error;
      const exp = d?.expires_at ? Date.parse(d.expires_at) : null;
      return { pro: d?.pro === true && (exp === null || exp > Date.now()), expiresAt: exp };
    },
    [uid],
    { pro: false, expiresAt: null },
    !!uid,
  );
  return { ...value, loading };
}
