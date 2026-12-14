/** Safety reports (pure helpers, unit-tested). */

/** Security plan: three upheld reports suspend the account. */
export const UPHELD_TO_SUSPEND = 3;
/** Reported chats are kept for review this long. */
export const EVIDENCE_DAYS = 30;
/** Resolved reports are kept this long (privacy policy), so repeat abuse can be recognised. */
export const REPORT_KEEP_DAYS = 365;
export const EVIDENCE_MESSAGES = 50;
/** More reports than this from one person in a day are not queued (abuse of the report button). */
export const REPORTS_PER_DAY = 10;

export type EvidenceMessage = { from: 'reporter' | 'reported'; kind: string; text: string | null; at: string | null };

/** Copies the recent chat for a reviewer, labelled by role instead of user id. */
export function evidenceFrom(
  messages: { sender?: unknown; kind?: unknown; text?: unknown; createdAt?: { toDate?: () => Date } | null }[],
  reporter: string,
): EvidenceMessage[] {
  return messages.slice(0, EVIDENCE_MESSAGES).map((m) => ({
    from: m.sender === reporter ? 'reporter' : 'reported',
    kind: typeof m.kind === 'string' ? m.kind : 'text',
    text: typeof m.text === 'string' ? m.text : null,
    at: m.createdAt?.toDate ? m.createdAt.toDate().toISOString() : null,
  }));
}

export const shouldSuspend = (upheldCount: number) => upheldCount >= UPHELD_TO_SUSPEND;
