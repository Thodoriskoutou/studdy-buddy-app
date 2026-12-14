import { db, enforceAppCheck, pairId } from './init.js';

import { FieldValue, Timestamp, type DocumentSnapshot, type Transaction } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { cardFor } from './cards.js';
import { swapFit } from './match.js';
import { MAX_DEVICES, notify } from './push.js';
import { allow } from './rateLimit.js';
import {
  cleanMessage,
  contactFlag,
  dayKey,
  FLAG_FIRST_MESSAGES,
  FREE_REQUESTS_PER_DAY,
  MESSAGES_PER_MINUTE,
  requestId,
  validateSession,
} from './social.js';

function requireUid(uid: string | undefined): string {
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  return uid;
}

function requireString(v: unknown, field: string): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > 300) throw new HttpsError('invalid-argument', `${field} is missing.`);
  return v;
}

async function limit(key: string, max: number, windowSeconds: number, message = 'Too many attempts. Try again later.') {
  if (!(await allow(db, key, max, windowSeconds))) throw new HttpsError('resource-exhausted', message);
}

const users = () => db.collection('users');
const profiles = () => db.collection('profiles');
const requests = () => db.collection('requests');
const matches = () => db.collection('matches');

async function isPro(uid: string): Promise<boolean> {
  const e = await db.collection('entitlements').doc(uid).get();
  return e.get('pro') === true;
}

async function blockedEitherWay(a: string, b: string) {
  const [ab, ba] = await db.getAll(users().doc(a).collection('blocks').doc(b), users().doc(b).collection('blocks').doc(a));
  return { iBlocked: ab.exists, theyBlocked: ba.exists };
}

/** Writes the match document. `swap` records, per member, what they learn and teach. */
function createMatch(tx: Transaction, a: DocumentSnapshot, b: DocumentSnapshot) {
  const pa = a.data()!;
  const pb = b.data()!;
  const fa = swapFit(pa as never, pb as never);
  const fb = swapFit(pb as never, pa as never);
  const id = pairId(a.id, b.id);
  const now = FieldValue.serverTimestamp();
  tx.set(matches().doc(id), {
    members: [a.id, b.id].sort(),
    status: 'active',
    createdAt: now,
    lastActivityAt: now,
    lastMessage: null,
    messageCount: 0,
    swap: {
      [a.id]: { learns: fa.theyTeachMe, teaches: fa.iTeachThem },
      [b.id]: { learns: fb.theyTeachMe, teaches: fb.iTeachThem },
    },
    read: { [a.id]: now, [b.id]: now },
  });
  return id;
}

/**
 * "Study together". Free accounts get 15 a day. If the other person already
 * asked you, it's an instant match. Requests to someone who blocked you look
 * sent but go nowhere, so a block is never revealed.
 */
export const sendRequest = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const to = requireString(request.data?.to, 'Person');
  if (to === me) throw new HttpsError('invalid-argument', 'That’s you.');
  await limit(`request:${me}`, 60, 3600);

  const { iBlocked, theyBlocked } = await blockedEitherWay(me, to);
  if (iBlocked) throw new HttpsError('failed-precondition', 'You blocked this person.');
  if (theyBlocked) return { status: 'sent' as const };

  const pro = await isPro(me);
  const today = dayKey();

  const result = await db.runTransaction(async (tx) => {
    const [meUser, meProfile, them, themUser, existingMatch, mine, theirs] = await tx.getAll(
      users().doc(me),
      profiles().doc(me),
      profiles().doc(to),
      users().doc(to),
      matches().doc(pairId(me, to)),
      requests().doc(requestId(me, to)),
      requests().doc(requestId(to, me)),
    );
    if (!meProfile.exists || meUser.get('status') !== 'active') {
      throw new HttpsError('failed-precondition', 'Finish your profile first.');
    }
    if (!them.exists || them.get('visible') !== true || themUser.get('status') !== 'active') {
      throw new HttpsError('not-found', 'This profile isn’t available.');
    }
    if (existingMatch.exists) return { status: 'matched' as const, matchId: existingMatch.id, isNew: false };
    if (mine.exists) return { status: 'sent' as const };

    const now = FieldValue.serverTimestamp();
    // They already asked me: match straight away.
    if (theirs.exists && theirs.get('status') === 'pending') {
      const matchId = createMatch(tx, meProfile, them);
      tx.update(theirs.ref, { status: 'accepted', revealed: true, answeredAt: now });
      tx.set(mine.ref, { from: me, to, status: 'accepted', createdAt: now, answeredAt: now, revealed: true });
      return { status: 'matched' as const, matchId, isNew: true };
    }

    const count = meUser.get('requestDay') === today ? (meUser.get('requestCount') ?? 0) : 0;
    if (!pro && count >= FREE_REQUESTS_PER_DAY) {
      throw new HttpsError('resource-exhausted', 'You’ve used today’s study requests.', { reason: 'quota' });
    }
    tx.update(meUser.ref, { requestDay: today, requestCount: count + 1 });

    // What the receiver sees on a locked card: only subjects and school type.
    const fit = swapFit(them.data() as never, meProfile.data() as never);
    tx.set(mine.ref, {
      from: me,
      to,
      status: 'pending',
      revealed: false,
      createdAt: now,
      preview: { learn: fit.theyTeachMe.slice(0, 2), teach: fit.iTeachThem.slice(0, 2), schoolType: meProfile.get('schoolType') },
    });
    return { status: 'sent' as const };
  });

  if (result.status === 'matched' && result.isNew) {
    const myName = (await profiles().doc(me).get()).get('firstName');
    await notify(to, 'match', { name: myName, route: `/match/${result.matchId}`, tag: result.matchId });
  } else if (result.status === 'sent' && !theyBlocked) {
    await notify(to, 'request', { route: '/requests', tag: 'requests' });
  }
  return result.status === 'matched' ? { status: 'matched', matchId: result.matchId } : { status: 'sent' };
});

/**
 * Incoming requests. Revealed ones (one free a day, or all with Pro) come as
 * full cards; the rest only show subjects and school type.
 */
export const listRequests = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  await limit(`listRequests:${me}`, 120, 3600);
  const [pro, meUser, meProfile, snap] = await Promise.all([
    isPro(me),
    users().doc(me).get(),
    profiles().doc(me).get(),
    requests().where('to', '==', me).where('status', '==', 'pending').orderBy('createdAt', 'desc').limit(50).get(),
  ]);
  if (!meProfile.exists) throw new HttpsError('failed-precondition', 'Finish your profile first.');

  const visible = snap.docs.filter((d) => pro || d.get('revealed') === true);
  const senders = visible.length ? await db.getAll(...visible.map((d) => profiles().doc(d.get('from')))) : [];
  const revealed = (
    await Promise.all(
      senders.map((p) => (p.exists ? cardFor(p.id, p.data()!, swapFit(meProfile.data() as never, p.data() as never)) : null)),
    )
  ).filter((c) => c !== null);

  const locked = snap.docs
    .filter((d) => !(pro || d.get('revealed') === true))
    .map((d) => ({
      id: d.id,
      learn: (d.get('preview.learn') as string[]) ?? [],
      teach: (d.get('preview.teach') as string[]) ?? [],
      schoolType: (d.get('preview.schoolType') as string) ?? 'other',
    }));

  return {
    revealed,
    locked,
    total: snap.size,
    pro,
    freeRevealAvailable: !pro && meUser.get('lastRevealDay') !== dayKey(),
  };
});

/** Uses the free daily reveal on one locked request. */
export const revealRequest = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const id = requireString(request.data?.id, 'Request');
  await limit(`reveal:${me}`, 30, 3600);
  const pro = await isPro(me);
  const today = dayKey();

  const from = await db.runTransaction(async (tx) => {
    const [req, meUser] = await tx.getAll(requests().doc(id), users().doc(me));
    if (!req.exists || req.get('to') !== me || req.get('status') !== 'pending') {
      throw new HttpsError('not-found', 'This request isn’t available any more.');
    }
    if (req.get('revealed') === true) return req.get('from') as string;
    if (!pro && meUser.get('lastRevealDay') === today) {
      throw new HttpsError('resource-exhausted', 'You’ve used today’s free reveal.', { reason: 'reveal-used' });
    }
    tx.update(req.ref, { revealed: true });
    if (!pro) tx.update(meUser.ref, { lastRevealDay: today });
    return req.get('from') as string;
  });

  const [meProfile, them] = await db.getAll(profiles().doc(me), profiles().doc(from));
  if (!them.exists) throw new HttpsError('not-found', 'This profile isn’t available.');
  return { card: await cardFor(from, them.data()!, swapFit(meProfile.data() as never, them.data() as never)) };
});

/** Accept (creates the match) or decline (silent) a revealed request. */
export const respondToRequest = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const from = requireString(request.data?.from, 'Person');
  const accept = request.data?.accept === true;
  await limit(`respond:${me}`, 120, 3600);
  const pro = await isPro(me);

  const result = await db.runTransaction(async (tx) => {
    const [req, meProfile, them, match] = await tx.getAll(
      requests().doc(requestId(from, me)),
      profiles().doc(me),
      profiles().doc(from),
      matches().doc(pairId(me, from)),
    );
    if (!req.exists || req.get('status') !== 'pending') {
      if (match.exists) return { matchId: match.id, isNew: false };
      throw new HttpsError('not-found', 'This request isn’t available any more.');
    }
    if (!pro && req.get('revealed') !== true) throw new HttpsError('permission-denied', 'Reveal this request first.');
    const now = FieldValue.serverTimestamp();
    if (!accept) {
      tx.update(req.ref, { status: 'declined', answeredAt: now });
      return { matchId: null, isNew: false };
    }
    if (!them.exists || !meProfile.exists) throw new HttpsError('not-found', 'This profile isn’t available.');
    const matchId = createMatch(tx, meProfile, them);
    tx.update(req.ref, { status: 'accepted', answeredAt: now });
    return { matchId, isNew: true };
  });

  if (result.isNew && result.matchId) {
    const myName = (await profiles().doc(me).get()).get('firstName');
    await notify(from, 'match', { name: myName, route: `/match/${result.matchId}`, tag: result.matchId });
  }
  return { matchId: result.matchId };
});

async function activeMatchFor(me: string, matchId: string) {
  const snap = await matches().doc(matchId).get();
  const members: string[] = snap.get('members') ?? [];
  if (!snap.exists || !members.includes(me)) throw new HttpsError('not-found', 'This chat isn’t available.');
  if (snap.get('status') !== 'active') throw new HttpsError('failed-precondition', 'This chat is closed.');
  return { snap, other: members.find((m) => m !== me)! };
}

/** Sends a chat message: rate-limited, and contact details flagged early in a chat. */
export const sendMessage = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const matchId = requireString(request.data?.matchId, 'Chat');
  let text: string;
  try {
    text = cleanMessage(request.data?.text);
  } catch (e) {
    throw new HttpsError('invalid-argument', (e as Error).message);
  }
  await limit(`message:${me}`, MESSAGES_PER_MINUTE, 60, 'You’re sending messages very fast. Wait a moment.');
  const { snap, other } = await activeMatchFor(me, matchId);

  const flag = (snap.get('messageCount') ?? 0) < FLAG_FIRST_MESSAGES ? contactFlag(text) : null;
  const ref = snap.ref.collection('messages').doc();
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(ref, { kind: 'text', sender: me, text, flag, createdAt: now });
  batch.update(snap.ref, {
    lastMessage: { text: text.slice(0, 120), sender: me, kind: 'text' },
    lastActivityAt: now,
    messageCount: FieldValue.increment(1),
    [`read.${me}`]: now,
  });
  await batch.commit();

  const myName = (await profiles().doc(me).get()).get('firstName');
  await notify(other, 'message', { name: myName, route: `/chat/${matchId}`, tag: matchId });
  return { id: ref.id };
});

/** Proposes a study session as a special message. Only the other member can answer it. */
export const proposeSession = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const matchId = requireString(request.data?.matchId, 'Chat');
  let session: ReturnType<typeof validateSession>;
  try {
    session = validateSession(request.data);
  } catch (e) {
    throw new HttpsError('invalid-argument', (e as Error).message);
  }
  await limit(`session:${me}`, 20, 86_400);
  const { snap, other } = await activeMatchFor(me, matchId);

  const ref = snap.ref.collection('messages').doc();
  const now = FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(ref, {
    kind: 'session',
    sender: me,
    createdAt: now,
    session: { at: Timestamp.fromDate(session.at), place: session.place, learn: session.learn, teach: session.teach, status: 'proposed' },
  });
  batch.update(snap.ref, {
    lastMessage: { text: 'Proposed a study session', sender: me, kind: 'session' },
    lastActivityAt: now,
    messageCount: FieldValue.increment(1),
    [`read.${me}`]: now,
  });
  await batch.commit();

  const myName = (await profiles().doc(me).get()).get('firstName');
  await notify(other, 'session', { name: myName, route: `/chat/${matchId}`, tag: matchId });
  return { id: ref.id };
});

/** Accepts or declines a proposed session. The proposer can't answer their own. */
export const answerSession = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const matchId = requireString(request.data?.matchId, 'Chat');
  const messageId = requireString(request.data?.messageId, 'Session');
  const accept = request.data?.accept === true;
  await limit(`answer:${me}`, 60, 3600);
  const { snap } = await activeMatchFor(me, matchId);

  const proposer = await db.runTransaction(async (tx) => {
    const msg = await tx.get(snap.ref.collection('messages').doc(messageId));
    if (!msg.exists || msg.get('kind') !== 'session') throw new HttpsError('not-found', 'This session isn’t available.');
    if (msg.get('sender') === me) throw new HttpsError('permission-denied', 'The other person answers this one.');
    if (msg.get('session.status') !== 'proposed') return null;
    tx.update(msg.ref, { 'session.status': accept ? 'accepted' : 'declined', 'session.answeredAt': FieldValue.serverTimestamp() });
    return msg.get('sender') as string;
  });

  if (proposer && accept) {
    const myName = (await profiles().doc(me).get()).get('firstName');
    await notify(proposer, 'sessionAccepted', { name: myName, route: `/chat/${matchId}`, tag: matchId });
  }
  return { ok: true };
});

/** Stores this device's push token (at most 5 devices per person). */
export const registerPushToken = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const token = requireString(request.data?.token, 'Token');
  const platform = request.data?.platform === 'ios' ? 'ios' : 'android';
  await limit(`pushToken:${me}`, 20, 3600);
  const ref = db.collection('pushTokens').doc(me);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const list: { token: string; platform: string; at: number }[] = snap.get('tokens') ?? [];
    const next = [{ token, platform, at: Date.now() }, ...list.filter((t) => t.token !== token)].slice(0, MAX_DEVICES);
    tx.set(ref, { tokens: next, updatedAt: FieldValue.serverTimestamp() });
  });
  return { ok: true };
});

/** Called on sign-out so a shared phone stops getting someone else's notifications. */
export const removePushToken = onCall({ enforceAppCheck }, async (request) => {
  const me = requireUid(request.auth?.uid);
  const token = requireString(request.data?.token, 'Token');
  const ref = db.collection('pushTokens').doc(me);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    tx.update(ref, { tokens: (snap.get('tokens') ?? []).filter((t: { token: string }) => t.token !== token) });
  });
  return { ok: true };
});

/**
 * Blocking (written by the app to users/{uid}/blocks/{other}) closes the chat
 * at once and drops pending requests both ways. The blocked person isn't told.
 */
export const onBlock = onDocumentCreated('users/{uid}/blocks/{other}', async (event) => {
  const { uid, other } = event.params;
  const match = matches().doc(pairId(uid, other));
  await db.runTransaction(async (tx) => {
    const [m, r1, r2] = await tx.getAll(match, requests().doc(requestId(uid, other)), requests().doc(requestId(other, uid)));
    if (m.exists && m.get('status') === 'active') {
      tx.update(match, { status: 'blocked', closedAt: FieldValue.serverTimestamp() });
    }
    for (const r of [r1, r2]) {
      if (r.exists && r.get('status') === 'pending') tx.update(r.ref, { status: 'declined', answeredAt: FieldValue.serverTimestamp() });
    }
  });
});
