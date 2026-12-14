import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, type Timestamp } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { currentUid, db } from '@/lib/firebase';

export type Session = { at: Date; place: string; learn: string; teach: string; status: 'proposed' | 'accepted' | 'declined' };

export type Message =
  | { id: string; kind: 'text'; sender: string; text: string; flag: string | null; at: number }
  | { id: string; kind: 'session'; sender: string; session: Session; at: number };

export type MatchInfo = { other: string; status: string; learns: string[]; teaches: string[] };

const ms = (t: Timestamp | null | undefined) => (t ? t.toMillis() : Date.now());

/** The match document, live (status changes to "blocked" close the chat). */
export function useMatchInfo(id: string | undefined): MatchInfo | null | 'missing' {
  const me = currentUid();
  const [info, setInfo] = useState<MatchInfo | null | 'missing'>(null);
  useEffect(() => {
    if (!id || !me) return;
    return onSnapshot(
      doc(db(), 'matches', id),
      (s) => {
        const d = s.data();
        if (!d) return setInfo('missing');
        setInfo({
          other: (d.members as string[]).find((m) => m !== me) ?? '',
          status: d.status,
          learns: d.swap?.[me]?.learns ?? [],
          teaches: d.swap?.[me]?.teaches ?? [],
        });
      },
      () => setInfo('missing'),
    );
  }, [id, me]);
  return info;
}

/** Newest 100 messages, newest first (for an inverted list). */
export function useMessages(id: string | undefined): Message[] {
  const [messages, setMessages] = useState<Message[]>([]);
  useEffect(() => {
    if (!id) return;
    const q = query(collection(db(), 'matches', id, 'messages'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (s) =>
        setMessages(
          s.docs.map((d) => {
            const m = d.data();
            if (m.kind === 'session') {
              return {
                id: d.id,
                kind: 'session',
                sender: m.sender,
                at: ms(m.createdAt),
                session: { ...m.session, at: (m.session.at as Timestamp).toDate() },
              };
            }
            return { id: d.id, kind: 'text', sender: m.sender, text: m.text, flag: m.flag ?? null, at: ms(m.createdAt) };
          }),
        ),
      () => {},
    );
  }, [id]);
  return messages;
}

/** Marks the chat read for me (the rules only allow my own read time). */
export function markRead(id: string) {
  const me = currentUid();
  if (!me) return;
  updateDoc(doc(db(), 'matches', id), { [`read.${me}`]: serverTimestamp() }).catch(() => {});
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
