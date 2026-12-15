import { swapFit } from '../_shared/match.ts';
import { MAX_DEVICES, notify } from '../_shared/push.ts';
import {
  ApiError,
  background,
  cardsFor,
  db,
  firstNameOf,
  isPro,
  limit,
  must,
  PROFILE_COLUMNS,
  profileOf,
  requireString,
  requireUuid,
  rpc,
  type ProfileRow,
} from '../_shared/server.ts';
import {
  cleanMessage,
  contactFlag,
  dayKey,
  FLAG_FIRST_MESSAGES,
  FREE_REQUESTS_PER_DAY,
  MESSAGES_PER_MINUTE,
  validateSession,
} from '../_shared/social.ts';

import type { Handlers } from './types.ts';

async function blockedEitherWay(a: string, b: string) {
  const rows = must(
    await db()
      .from('blocks')
      .select('blocker')
      .or(`and(blocker.eq.${a},blocked.eq.${b}),and(blocker.eq.${b},blocked.eq.${a})`),
  ) as { blocker: string }[];
  return { iBlocked: rows.some((r) => r.blocker === a), theyBlocked: rows.some((r) => r.blocker === b) };
}

/** Per member: what they learn from and teach the other. */
function swapFor(a: ProfileRow, b: ProfileRow) {
  const fa = swapFit(a, b);
  const fb = swapFit(b, a);
  return {
    [a.id]: { learns: fa.theyTeachMe, teaches: fa.iTeachThem },
    [b.id]: { learns: fb.theyTeachMe, teaches: fb.iTeachThem },
  };
}

/**
 * A locked request is shown by an opaque id, so the sender's account id never
 * reaches someone who hasn't revealed (or paid for) who it is.
 */
async function lockedId(reqId: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`locked:${reqId}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function activeMatchFor(me: string, matchId: string) {
  const m = must(
    await db().from('matches').select('id, member_a, member_b, status, message_count').eq('id', matchId).maybeSingle(),
  ) as { member_a: string; member_b: string; status: string; message_count: number } | null;
  if (!m || (m.member_a !== me && m.member_b !== me)) throw new ApiError('not-found', 'This chat isn’t available.');
  if (m.status !== 'active') throw new ApiError('failed-precondition', 'This chat is closed.');
  return { match: m, other: m.member_a === me ? m.member_b : m.member_a };
}

const MATCH_ID = /^[0-9a-f-]{36}_[0-9a-f-]{36}$/;
const requireMatchId = (v: unknown) => {
  const id = requireString(v, 'Chat');
  if (!MATCH_ID.test(id)) throw new ApiError('not-found', 'This chat isn’t available.');
  return id;
};

export const socialHandlers: Handlers = {
  /**
   * "Study together". Free accounts get 15 a day. If the other person already
   * asked you, it's an instant match. Requests to someone who blocked you look
   * sent but go nowhere, so a block is never revealed.
   */
  async sendRequest({ uid: me, data }) {
    const to = requireUuid(data.to, 'Person');
    if (to === me) throw new ApiError('invalid-argument', 'That’s you.');
    await limit(`request:${me}`, 60, 3600);

    const { iBlocked, theyBlocked } = await blockedEitherWay(me, to);
    if (iBlocked) throw new ApiError('failed-precondition', 'You blocked this person.');
    if (theyBlocked) return { status: 'sent' };

    const [pro, mine, them] = await Promise.all([isPro(me), profileOf(me), profileOf(to)]);
    if (!mine) throw new ApiError('failed-precondition', 'Finish your profile first.');
    if (!them) throw new ApiError('not-found', 'This profile isn’t available.');

    // What the receiver sees on a locked card: only subjects and school type.
    const fit = swapFit(them, mine);
    const preview = { learn: fit.theyTeachMe.slice(0, 2), teach: fit.iTeachThem.slice(0, 2), schoolType: mine.school_type };

    const result = await rpc<{ status: 'sent' | 'matched'; matchId?: string; isNew?: boolean }>('send_request', {
      me,
      other: to,
      pro,
      free_per_day: FREE_REQUESTS_PER_DAY,
      preview,
      swap: swapFor(mine, them),
    });
    if (result.status === 'matched' && result.isNew) {
      background(notify(to, 'match', { name: mine.first_name, route: `/match/${result.matchId}`, tag: result.matchId }));
    } else if (result.status === 'sent') {
      background(notify(to, 'request', { route: '/requests', tag: 'requests' }));
    }
    return result.status === 'matched' ? { status: 'matched', matchId: result.matchId } : { status: 'sent' };
  },

  /**
   * Incoming requests. Revealed ones (one free a day, or all with Pro) come as
   * full cards; the rest only show subjects and school type.
   */
  async listRequests({ uid: me }) {
    await limit(`listRequests:${me}`, 120, 3600);
    const [pro, account, mine, pending] = await Promise.all([
      isPro(me),
      db().from('accounts').select('last_reveal_day').eq('id', me).maybeSingle(),
      profileOf(me),
      db()
        .from('requests')
        .select('id, from_uid, revealed, preview')
        .eq('to_uid', me)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (!mine) throw new ApiError('failed-precondition', 'Finish your profile first.');
    const requests = must(pending) as { id: string; from_uid: string; revealed: boolean; preview: Record<string, unknown> | null }[];

    const visible = requests.filter((r) => pro || r.revealed);
    const senders = visible.length
      ? (must(await db().from('profiles').select(PROFILE_COLUMNS).in('id', visible.map((r) => r.from_uid))) as ProfileRow[])
      : [];
    const byId = new Map(senders.map((p) => [p.id, p]));
    const revealed = await cardsFor(
      visible.flatMap((r) => {
        const row = byId.get(r.from_uid);
        return row ? [{ row, fit: swapFit(mine, row) }] : [];
      }),
    );

    const locked = await Promise.all(
      requests
        .filter((r) => !(pro || r.revealed))
        .map(async (r) => ({
          id: await lockedId(r.id),
          learn: (r.preview?.learn as string[]) ?? [],
          teach: (r.preview?.teach as string[]) ?? [],
          schoolType: (r.preview?.schoolType as string) ?? 'other',
        })),
    );

    return {
      revealed,
      locked,
      total: requests.length,
      pro,
      freeRevealAvailable: !pro && account.data?.last_reveal_day !== dayKey(),
    };
  },

  /** Uses the free daily reveal on one locked request. */
  async revealRequest({ uid: me, data }) {
    const id = requireString(data.id, 'Request');
    await limit(`reveal:${me}`, 30, 3600);
    const pending = must(
      await db().from('requests').select('id').eq('to_uid', me).eq('status', 'pending').limit(200),
    ) as { id: string }[];
    let reqId: string | undefined;
    for (const r of pending) if ((await lockedId(r.id)) === id) reqId = r.id;
    if (!reqId) throw new ApiError('not-found', 'This request isn’t available any more.');

    const from = await rpc<string>('reveal_request', { me, request: reqId, pro: await isPro(me) });
    const [mine, them] = await Promise.all([profileOf(me), profileOf(from)]);
    if (!mine || !them) throw new ApiError('not-found', 'This profile isn’t available.');
    const [card] = await cardsFor([{ row: them, fit: swapFit(mine, them) }]);
    return { card };
  },

  /** Accept (creates the match) or decline (silent) a revealed request. */
  async respondToRequest({ uid: me, data }) {
    const from = requireUuid(data.from, 'Person');
    const accept = data.accept === true;
    await limit(`respond:${me}`, 120, 3600);
    const [pro, mine, them] = await Promise.all([isPro(me), profileOf(me), profileOf(from)]);
    const result = await rpc<{ matchId: string | null; isNew: boolean }>('respond_to_request', {
      me,
      sender: from,
      accept,
      pro,
      swap: mine && them ? swapFor(mine, them) : {},
    });
    if (result.isNew && result.matchId) {
      background(notify(from, 'match', { name: mine?.first_name, route: `/match/${result.matchId}`, tag: result.matchId }));
    }
    return { matchId: result.matchId };
  },

  /** Sends a chat message: rate-limited, and contact details flagged early in a chat. */
  async sendMessage({ uid: me, data }) {
    const matchId = requireMatchId(data.matchId);
    let text: string;
    try {
      text = cleanMessage(data.text);
    } catch (e) {
      throw new ApiError('invalid-argument', (e as Error).message);
    }
    await limit(`message:${me}`, MESSAGES_PER_MINUTE, 60, 'You’re sending messages very fast. Wait a moment.');
    const { match, other } = await activeMatchFor(me, matchId);
    const flag = (match.message_count ?? 0) < FLAG_FIRST_MESSAGES ? contactFlag(text) : null;
    const id = await rpc<string>('post_message', { me, match: matchId, kind: 'text', body: text, flag, session: null, preview: text });
    background(firstNameOf(me).then((name) => notify(other, 'message', { name, route: `/chat/${matchId}`, tag: matchId })));
    return { id };
  },

  /** Proposes a study session as a special message. Only the other member can answer it. */
  async proposeSession({ uid: me, data }) {
    const matchId = requireMatchId(data.matchId);
    let session: ReturnType<typeof validateSession>;
    try {
      session = validateSession(data);
    } catch (e) {
      throw new ApiError('invalid-argument', (e as Error).message);
    }
    await limit(`session:${me}`, 20, 86_400);
    const { other } = await activeMatchFor(me, matchId);
    const id = await rpc<string>('post_message', {
      me,
      match: matchId,
      kind: 'session',
      body: null,
      flag: null,
      session: { at: session.at.toISOString(), place: session.place, learn: session.learn, teach: session.teach, status: 'proposed' },
      preview: 'Proposed a study session',
    });
    background(firstNameOf(me).then((name) => notify(other, 'session', { name, route: `/chat/${matchId}`, tag: matchId })));
    return { id };
  },

  /** Accepts or declines a proposed session. The proposer can't answer their own. */
  async answerSession({ uid: me, data }) {
    const matchId = requireMatchId(data.matchId);
    const messageId = requireUuid(data.messageId, 'Session');
    const accept = data.accept === true;
    await limit(`answer:${me}`, 60, 3600);
    await activeMatchFor(me, matchId);
    const proposer = await rpc<string | null>('answer_session', { me, match: matchId, message: messageId, accept });
    if (proposer && accept) {
      background(
        firstNameOf(me).then((name) => notify(proposer, 'sessionAccepted', { name, route: `/chat/${matchId}`, tag: matchId })),
      );
    }
    return { ok: true };
  },

  /** Stores this device's Expo push token (at most 5 devices per person; one person per device). */
  async registerPushToken({ uid: me, data }) {
    const token = requireString(data.token, 'Token');
    if (!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(token)) throw new ApiError('invalid-argument', 'Token is not valid.');
    const platform = data.platform === 'ios' ? 'ios' : 'android';
    await limit(`pushToken:${me}`, 20, 3600);
    // A shared phone only notifies whoever signed in last.
    must(await db().from('push_tokens').delete().eq('token', token).neq('uid', me));
    must(await db().from('push_tokens').upsert({ uid: me, token, platform, at: new Date().toISOString() }));
    const all = must(
      await db().from('push_tokens').select('token').eq('uid', me).order('at', { ascending: false }),
    ) as { token: string }[];
    const extra = all.slice(MAX_DEVICES).map((t) => t.token);
    if (extra.length > 0) must(await db().from('push_tokens').delete().eq('uid', me).in('token', extra));
    return { ok: true };
  },

  /** Called on sign-out so a shared phone stops getting someone else's notifications. */
  async removePushToken({ uid: me, data }) {
    const token = requireString(data.token, 'Token');
    must(await db().from('push_tokens').delete().eq('uid', me).eq('token', token));
    return { ok: true };
  },
};
