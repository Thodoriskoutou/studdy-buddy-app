import { REPORT_KEEP_DAYS, shouldSuspend } from '../_shared/moderation.ts';
import { syncEntitlement } from '../_shared/revenuecat.ts';
import { ApiError, db, limit, must, requireAdmin, requireUuid, rpc } from '../_shared/server.ts';

import type { Handlers } from './types.ts';

async function upheldCount(uid: string): Promise<number> {
  const { count, error } = await db()
    .from('reports')
    .select('id', { count: 'exact', head: true })
    .eq('reported', uid)
    .eq('status', 'upheld');
  if (error) throw new ApiError('internal', 'Something went wrong.');
  return count ?? 0;
}

/** Hides the account, closes its chats and bans the sign-in account, which also ends open sessions. */
async function suspend(uid: string) {
  await rpc('suspend_account', { uid });
  const { error } = await db().auth.admin.updateUserById(uid, { ban_duration: '876000h' });
  if (error) console.warn('suspend: ban failed', error.message);
}

export const moderationHandlers: Handlers = {
  /** Admin review queue: open reports, oldest first. */
  async listReports({ uid }) {
    await requireAdmin(uid);
    const open = must(
      await db()
        .from('reports')
        .select('id, reported, reason, details, created_at')
        .eq('status', 'open')
        .order('created_at', { ascending: true })
        .limit(30),
    ) as { id: string; reported: string; reason: string; details: string; created_at: string }[];
    const reports = await Promise.all(
      open.map(async (r) => {
        const [profile, evidence, upheld] = await Promise.all([
          db().from('profiles').select('first_name, bio').eq('id', r.reported).maybeSingle(),
          db().from('report_evidence').select('messages').eq('report_id', r.id).maybeSingle(),
          upheldCount(r.reported),
        ]);
        return {
          id: r.id,
          reason: r.reason,
          details: r.details ?? '',
          createdAt: Date.parse(r.created_at) || null,
          reported: {
            uid: r.reported,
            firstName: profile.data?.first_name ?? '(deleted)',
            bio: profile.data?.bio ?? '',
            upheld,
          },
          messages: evidence.data?.messages ?? [],
        };
      }),
    );
    return { reports };
  },

  /** Uphold or dismiss a report. The third upheld report suspends the account. */
  async resolveReport({ uid: admin, data }) {
    await requireAdmin(admin);
    const id = requireUuid(data.id, 'id');
    const uphold = data.uphold === true;
    const now = Date.now();
    const rows = must(
      await db()
        .from('reports')
        .update({
          status: uphold ? 'upheld' : 'dismissed',
          resolved_by: admin,
          resolved_at: new Date(now).toISOString(),
          // Privacy policy: reports are kept up to 12 months after they are resolved.
          expire_at: new Date(now + REPORT_KEEP_DAYS * 86_400_000).toISOString(),
        })
        .eq('id', id)
        .eq('status', 'open')
        .select('reported'),
    ) as { reported: string }[];
    if (rows.length === 0) throw new ApiError('not-found', 'Already handled.');
    if (!uphold) return { suspended: false };

    const upheld = await upheldCount(rows[0].reported);
    if (!shouldSuspend(upheld)) return { suspended: false, upheld };
    await suspend(rows[0].reported);
    return { suspended: true, upheld };
  },

  /** Called by the app right after a purchase or restore, so Pro unlocks without waiting for the webhook. */
  async syncPro({ uid }) {
    await limit(`syncPro:${uid}`, 20, 3600);
    try {
      return { pro: await syncEntitlement(uid) };
    } catch (e) {
      console.warn('syncPro failed', String(e));
      throw new ApiError('unavailable', 'Couldn’t check your purchase. Try again in a minute.');
    }
  },
};
