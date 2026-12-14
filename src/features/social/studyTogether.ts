import { callables } from '@/lib/firebase';

export type StudyTogetherResult =
  | { kind: 'sent' }
  | { kind: 'matched'; matchId: string }
  | { kind: 'quota' }
  | { kind: 'error' };

/** "Study together": sends a request, or matches at once if they already asked you. */
export async function studyTogether(uid: string): Promise<StudyTogetherResult> {
  try {
    const { data } = await callables.sendRequest()({ to: uid });
    return data.status === 'matched' ? { kind: 'matched', matchId: data.matchId } : { kind: 'sent' };
  } catch (e) {
    const reason = (e as { details?: { reason?: string } }).details?.reason;
    return reason === 'quota' ? { kind: 'quota' } : { kind: 'error' };
  }
}

export const QUOTA_TEXT = 'You’ve used today’s 15 study requests. You get 15 more tomorrow, or no limit with Pro.';
