/**
 * Push notifications through Expo's push service (free; it delivers through
 * APNs and FCM with the credentials stored in EAS). Content never includes
 * message text, and a failed notification never fails the action behind it.
 */
import { db, env } from './server.ts';
import { pushText } from './social.ts';

export const MAX_DEVICES = 5;

type PushKind = Parameters<typeof pushText>[0];

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

/** Sends to every device of `uid`, unless they turned push off. Dead tokens are removed. */
export async function notify(uid: string, kind: PushKind, opts: { name?: string; route: string; tag?: string }) {
  try {
    const [account, devices] = await Promise.all([
      db().from('accounts').select('settings').eq('id', uid).maybeSingle(),
      db().from('push_tokens').select('token').eq('uid', uid),
    ]);
    if (account.data?.settings?.push === false) return;
    const tokens = (devices.data ?? []).map((d: { token: string }) => d.token);
    if (tokens.length === 0) return;

    const { title, body } = pushText(kind, opts.name);
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    // Optional: Expo "enhanced push security" access token.
    const access = env('EXPO_ACCESS_TOKEN', '');
    if (access) headers.Authorization = `Bearer ${access}`;

    const res = await fetch(EXPO_PUSH, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        tokens.map((to: string) => ({
          to,
          title,
          body,
          data: { route: opts.route },
          sound: 'default',
          priority: 'high',
          channelId: 'default',
          // Groups a chat's notifications together on the lock screen.
          ...(opts.tag ? { threadId: opts.tag, collapseId: opts.tag } : {}),
        })),
      ),
    });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
    const { data } = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    const dead = (data ?? [])
      .map((t, i) => (t.status === 'error' && t.details?.error === 'DeviceNotRegistered' ? tokens[i] : null))
      .filter((t): t is string => t !== null);
    if (dead.length > 0) await db().from('push_tokens').delete().eq('uid', uid).in('token', dead);
  } catch (e) {
    console.warn('notify failed', kind, (e as Error).message);
  }
}
