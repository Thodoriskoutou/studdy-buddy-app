import { supabase } from '@/lib/backend';

export const REPORT_REASONS = [
  'Fake profile or scam',
  'Inappropriate photos',
  'Harassment or hate',
  'Seems under 18',
  'Spam or selling',
  'Something else',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

async function call(fn: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw error;
}

/** Hides someone from Discover for 30 days. */
export async function skip(uid: string) {
  await call('skip_person', { other: uid });
}

/** Blocking is silent: the other person is never told. It closes any chat at once. */
export async function block(uid: string) {
  await call('block_person', { other: uid });
}

/** Reports go to the moderation queue with a copy of the recent chat, kept 30 days. */
export async function report(uid: string, reason: ReportReason, details: string, alsoBlock: boolean) {
  await call('report_person', { reported: uid, reason, details: details.trim().slice(0, 1000), also_block: alsoBlock });
}
