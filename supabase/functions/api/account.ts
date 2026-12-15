import { strToU8, zipSync } from 'fflate';

import { EXPORT_LINK_DAYS, EXPORTS_PER_DAY, otherPerson, pick, README, toPlain } from '../_shared/account.ts';
import { photoPath } from '../_shared/photos.ts';
import { deleteRevenueCatCustomer } from '../_shared/revenuecat.ts';
import { ApiError, db, limit, must, requireAdmin, requireUuid } from '../_shared/server.ts';

import type { Handlers } from './types.ts';

type Row = Record<string, unknown>;

async function namesFor(ids: Iterable<string>): Promise<Map<string, string>> {
  const unique = [...new Set(ids)].filter(Boolean);
  const out = new Map<string, string>();
  for (let i = 0; i < unique.length; i += 100) {
    const rows = must(await db().from('profiles').select('id, first_name').in('id', unique.slice(i, i + 100))) as Row[];
    for (const r of rows) out.set(r.id as string, otherPerson(r.first_name));
  }
  return out;
}

/** Removes every file in a person's folder of a bucket. */
async function removeFolder(bucket: string, uid: string) {
  const store = db().storage.from(bucket);
  for (;;) {
    const { data, error } = await store.list(uid, { limit: 100 });
    if (error) throw error;
    if (!data || data.length === 0) return;
    const { error: rmErr } = await store.remove(data.map((f) => `${uid}/${f.name}`));
    if (rmErr) throw rmErr;
    if (data.length < 100) return;
  }
}

/**
 * Deletes everything about `uid`: files first, then the RevenueCat customer,
 * then the sign-in account, which removes every database row about them
 * (profile, matches and messages, requests, settings, location, Pro, push
 * devices). Reports other people made about them are kept for safety review;
 * reports they made no longer name them. Failed steps are recorded so the
 * data controller can finish within 30 days.
 */
async function deleteUserData(uid: string) {
  const failed: string[] = [];
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      failed.push(name);
      console.error('deleteAccount step failed', name, String(e));
    }
  };

  // Hide from everyone straight away.
  await step('hide', async () => {
    await db().from('accounts').update({ status: 'deleting' }).eq('id', uid);
    await db().from('profiles').update({ visible: false }).eq('id', uid);
  });
  await step('files', () => Promise.all(['photos', 'uploads', 'exports'].map((b) => removeFolder(b, uid))));
  await step('revenuecat', () => deleteRevenueCatCustomer(uid));
  await step('user', async () => {
    const { error } = await db().auth.admin.deleteUser(uid);
    if (error && error.status !== 404) throw error;
  });

  if (failed.length > 0) {
    await db().from('deletion_follow_ups').upsert({ uid, failed, at: new Date().toISOString() });
  }
}

export const accountHandlers: Handlers = {
  /** People you blocked, by first name, for Settings › Blocked people. */
  async listBlocked({ uid }) {
    await limit(`listBlocked:${uid}`, 60, 3600);
    const blocks = must(
      await db().from('blocks').select('blocked, at').eq('blocker', uid).order('at', { ascending: false }).limit(200),
    ) as { blocked: string; at: string }[];
    const names = await namesFor(blocks.map((b) => b.blocked));
    return {
      people: blocks.map((b) => ({ uid: b.blocked, firstName: names.get(b.blocked) ?? 'Someone', at: Date.parse(b.at) || null })),
    };
  },

  /**
   * Download my data (GDPR right of access). Builds a zip with data.json and
   * your photos, stores it in the private exports bucket and returns a 7-day link.
   */
  async requestExport({ uid }) {
    await limit(`export:${uid}`, EXPORTS_PER_DAY, 86_400, 'You can download your data twice a day.');
    const one = (table: string, cols = '*') => db().from(table).select(cols).eq('id', uid).maybeSingle();
    const [account, profile, location, entitlement, devices, blocks, skips, sent, received, matches, myMessages] = await Promise.all([
      one('accounts'),
      one('profiles'),
      one('locations', 'cell, updated_at'),
      one('entitlements'),
      db().from('push_tokens').select('platform').eq('uid', uid),
      db().from('blocks').select('blocked, at').eq('blocker', uid),
      db().from('skips').select('skipped, at').eq('skipper', uid),
      db().from('requests').select('to_uid, status, created_at, answered_at').eq('from_uid', uid),
      db().from('requests').select('from_uid, status, revealed, created_at, answered_at').eq('to_uid', uid),
      db().from('matches').select('id, member_a, member_b, status, created_at, closed_at, swap').or(`member_a.eq.${uid},member_b.eq.${uid}`),
      db().from('messages').select('match_id, kind, text, session, created_at').eq('sender', uid).order('created_at'),
    ]);
    const acc = must(account) as Row | null;
    if (!acc) throw new ApiError('failed-precondition', 'No account data found.');
    const prof = must(profile) as Row | null;
    const ms = (must(matches) ?? []) as Row[];
    const other = (m: Row) => (m.member_a === uid ? m.member_b : m.member_a) as string;
    const list = <T>(r: { data: T[] | null }) => r.data ?? [];

    const names = await namesFor([
      ...list(blocks).map((b: Row) => b.blocked as string),
      ...list(skips).map((s: Row) => s.skipped as string),
      ...list(sent).map((r: Row) => r.to_uid as string),
      ...list(received).map((r: Row) => r.from_uid as string),
      ...ms.map(other),
    ]);
    const name = (id: string) => names.get(id) ?? 'Someone';
    const messages = list(myMessages) as Row[];

    const data = {
      exportedAt: new Date().toISOString(),
      account: pick(acc, ['birthdate', 'status', 'settings', 'created_at', 'updated_at', 'last_reveal_day', 'last_boost_at']),
      profile: prof ? pick(prof, ['first_name', 'age', 'school_type', 'school', 'programme', 'level', 'bio', 'strong', 'weak', 'tags', 'photos', 'paused', 'boost_until', 'updated_at']) : null,
      approximateLocation: pick((location.data ?? undefined) as Row | undefined, ['cell', 'updated_at']),
      pro: pick((entitlement.data ?? undefined) as Row | undefined, ['pro', 'expires_at', 'product_id', 'store', 'updated_at']),
      notificationDevices: list(devices).map((d: Row) => (d.platform as string) ?? 'unknown'),
      blocked: list(blocks).map((b: Row) => ({ person: name(b.blocked as string), at: toPlain(b.at) })),
      skipped: list(skips).map((s: Row) => ({ person: name(s.skipped as string), at: toPlain(s.at) })),
      requestsSent: list(sent).map((r: Row) => ({ to: name(r.to_uid as string), ...pick(r, ['status', 'created_at', 'answered_at']) })),
      requestsReceived: list(received).map((r: Row) => ({
        from: name(r.from_uid as string),
        ...pick(r, ['status', 'revealed', 'created_at', 'answered_at']),
      })),
      matches: ms.map((m) => {
        const swap = (m.swap as Record<string, { learns?: string[]; teaches?: string[] }> | null)?.[uid];
        return {
          with: name(other(m)),
          ...pick(m, ['status', 'created_at', 'closed_at']),
          youLearn: swap?.learns ?? [],
          youTeach: swap?.teaches ?? [],
          messagesYouSent: messages.filter((x) => x.match_id === m.id).map((x) => pick(x, ['kind', 'text', 'session', 'created_at'])),
        };
      }),
    };

    const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
      'README.txt': strToU8(README),
      'data.json': strToU8(JSON.stringify(data, null, 2)),
    };
    const photoIds = (prof?.photos as string[] | undefined) ?? [];
    for (const [i, id] of photoIds.entries()) {
      const { data: blob } = await db().storage.from('photos').download(photoPath(uid, id));
      // JPEGs don't compress; storing them keeps the function within its CPU budget.
      if (blob) files[`photos/photo-${i + 1}.jpg`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
    }
    const zip = zipSync(files, { level: 6 });

    await removeFolder('exports', uid).catch(() => {});
    const path = `${uid}/study-buddy-data-${Date.now()}.zip`;
    const exportsBucket = db().storage.from('exports');
    const { error } = await exportsBucket.upload(path, zip, { contentType: 'application/zip', upsert: true });
    if (error) throw new ApiError('unavailable', 'Couldn’t prepare your data. Try again later.');
    const seconds = EXPORT_LINK_DAYS * 86_400 - 60;
    const { data: link, error: linkErr } = await exportsBucket.createSignedUrl(path, seconds, { download: 'study-buddy-data.zip' });
    if (linkErr || !link) throw new ApiError('unavailable', 'Couldn’t prepare your data. Try again later.');
    return { url: link.signedUrl, expiresAt: Date.now() + seconds * 1000, bytes: zip.byteLength };
  },

  /** Delete account (Settings). */
  async deleteAccount({ uid, data }) {
    if (data.confirm !== true) throw new ApiError('invalid-argument', 'Please confirm.');
    await limit(`delete:${uid}`, 5, 3600);
    await deleteUserData(uid);
    return { deleted: true };
  },

  /**
   * Deletion requested without the app (privacy policy, /delete-account):
   * an admin runs it after confirming who is asking.
   */
  async adminDeleteAccount({ uid: admin, data }) {
    await requireAdmin(admin);
    const uid = requireUuid(data.uid, 'uid');
    if (uid === admin) throw new ApiError('invalid-argument', 'Use Settings › Delete account for your own account.');
    await limit(`adminDelete:${admin}`, 20, 3600);
    await deleteUserData(uid);
    console.info('adminDeleteAccount', { by: admin, uid });
    return { deleted: true };
  },
};
