import { currentUid, supabase } from '@/lib/backend';
import { useLive } from '@/lib/live';

export type Session = { at: Date; place: string; learn: string; teach: string; status: 'proposed' | 'accepted' | 'declined' };

export type Message =
  | { id: string; kind: 'text'; sender: string; text: string; flag: string | null; at: number }
  | { id: string; kind: 'session'; sender: string; session: Session; at: number };

export type MatchInfo = { other: string; status: string; learns: string[]; teaches: string[] };

type MessageRow = {
  id: string;
  kind: 'text' | 'session';
  sender: string;
  text: string | null;
  flag: string | null;
  session: { at: string; place: string; learn: string; teach: string; status: Session['status'] } | null;
  created_at: string;
};

/** The match, live (a block changes its status and closes the chat). */
export function useMatchInfo(id: string | undefined): MatchInfo | null | 'missing' {
  const me = currentUid();
  const { value } = useLive<MatchInfo | null | 'missing'>(
    [{ table: 'matches', filter: `id=eq.${id}` }],
    async () => {
      const { data, error } = await supabase.from('matches').select('member_a, member_b, status, swap').eq('id', id!).maybeSingle();
      if (error) throw error;
      if (!data) return 'missing';
      return {
        other: data.member_a === me ? data.member_b : data.member_a,
        status: data.status,
        learns: data.swap?.[me!]?.learns ?? [],
        teaches: data.swap?.[me!]?.teaches ?? [],
      };
    },
    [id, me],
    null,
    !!id && !!me,
  );
  return value;
}

/** Newest 100 messages, newest first (for an inverted list), live. */
export function useMessages(id: string | undefined): Message[] {
  const { value } = useLive<Message[]>(
    [{ table: 'messages', filter: `match_id=eq.${id}` }],
    async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('id, kind, sender, text, flag, session, created_at')
        .eq('match_id', id!)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data as MessageRow[]).map((m): Message => {
        const at = Date.parse(m.created_at);
        if (m.kind === 'session' && m.session) {
          return { id: m.id, kind: 'session', sender: m.sender, at, session: { ...m.session, at: new Date(m.session.at) } };
        }
        return { id: m.id, kind: 'text', sender: m.sender, text: m.text ?? '', flag: m.flag ?? null, at };
      });
    },
    [id],
    [],
    !!id,
  );
  return value;
}

/** Marks the chat read for me (the server only lets me set my own read time). */
export function markRead(id: string) {
  if (!currentUid()) return;
  Promise.resolve(supabase.rpc('mark_read', { match: id })).catch(() => {});
}

export const FLAG_TEXT: Record<string, string> = {
  phone: 'shared a phone number',
  email: 'shared an email address',
  link: 'shared a link',
  handle: 'shared a social media handle',
};

export function formatWhen(d: Date): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

export function formatTime(msValue: number): string {
  const d = new Date(msValue);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(d);
  }
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(d);
}
