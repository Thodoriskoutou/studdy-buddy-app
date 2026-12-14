import { db, enforceAppCheck, pairId } from './init.js';

import { FieldValue, Timestamp, type DocumentSnapshot } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { parseFilters, rankFeed, SKIP_DAYS, FEED_SIZE, type Candidate } from './discover.js';
import { encodeGeohash } from './geo.js';
import { cardFor } from './cards.js';
import { isPro } from './common.js';
import { subjectKeys, validateEditable, ValidationError } from './profile.js';
import { allow } from './rateLimit.js';

const CANDIDATES_PER_QUERY = 100;

function requireUid(uid: string | undefined): string {
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  return uid;
}

/** Edits the public profile. Every field is validated again; age and photos are not editable here. */
export const updateProfile = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  if (!(await allow(db, `profile:${uid}`, 30, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many changes. Try again later.');
  }
  let p: ReturnType<typeof validateEditable>;
  try {
    p = validateEditable(request.data, { withBio: true });
  } catch (e) {
    if (e instanceof ValidationError) throw new HttpsError('invalid-argument', e.message);
    throw e;
  }
  const ref = db.collection('profiles').doc(uid);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Finish your profile first.');
  await ref.update({
    ...p,
    strongKeys: subjectKeys(p.strong),
    weakKeys: subjectKeys(p.weak),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true };
});

/**
 * Stores an approximate location as a ~1 km cell in locations/{uid}, which
 * only functions can read. The exact reading is never stored or returned.
 */
export const updateLocation = onCall({ enforceAppCheck }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const lat = request.data?.lat;
  const lng = request.data?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new HttpsError('invalid-argument', 'Location is not valid.');
  }
  // One update per 10 minutes is plenty and stops "walking around" probes.
  if (!(await allow(db, `location:${uid}`, 1, 600))) return { updated: false };
  await db
    .collection('locations')
    .doc(uid)
    .set({ cell: encodeGeohash(lat, lng), updatedAt: FieldValue.serverTimestamp() });
  return { updated: true };
});

function toCandidate(snap: DocumentSnapshot, cell: string | null): Candidate {
  const d = snap.data() ?? {};
  return {
    uid: snap.id,
    firstName: d.firstName ?? '',
    age: d.age ?? 0,
    schoolType: d.schoolType ?? 'other',
    school: d.school ?? '',
    programme: d.programme ?? '',
    level: d.level ?? '',
    bio: d.bio ?? '',
    strong: d.strong ?? [],
    weak: d.weak ?? [],
    tags: d.tags ?? [],
    photos: d.photos ?? [],
    cell,
    paused: d.paused === true,
    boostUntil: d.boostUntil?.toMillis?.() ?? 0,
  };
}

/**
 * The Discover deck: people who can teach you something or whom you can
 * teach, ranked by swap fit. Distances are rounded and offset per pair, and
 * photos come as short-lived signed links.
 */
export const discoverFeed = onCall({ enforceAppCheck, memory: '512MiB' }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  if (!(await allow(db, `feed:${uid}`, 60, 3600))) {
    throw new HttpsError('resource-exhausted', 'Too many refreshes. Try again later.');
  }
  const filters = parseFilters(request.data?.filters, await isPro(uid));

  const [meSnap, myLoc, userSnap] = await Promise.all([
    db.collection('profiles').doc(uid).get(),
    db.collection('locations').doc(uid).get(),
    db.collection('users').doc(uid).get(),
  ]);
  if (!meSnap.exists || userSnap.get('status') !== 'active') {
    throw new HttpsError('failed-precondition', 'Finish your profile first.');
  }
  const me = toCandidate(meSnap, myLoc.get('cell') ?? null);
  const myWeak: string[] = meSnap.get('weakKeys') ?? subjectKeys(me.weak);
  const myStrong: string[] = meSnap.get('strongKeys') ?? subjectKeys(me.strong);

  // Two queries: people strong in what I want to learn, and people who want
  // to learn what I'm strong in. A learn filter narrows it to the first.
  const visible = db.collection('profiles').where('visible', '==', true);
  const queries = [
    visible.where('strongKeys', 'array-contains-any', filters.learn ? [filters.learn] : myWeak).limit(CANDIDATES_PER_QUERY),
  ];
  if (!filters.learn) {
    queries.push(visible.where('weakKeys', 'array-contains-any', myStrong).limit(CANDIDATES_PER_QUERY));
  }
  const since = Timestamp.fromMillis(Date.now() - SKIP_DAYS * 86_400_000);
  const requests = db.collection('requests');
  const [results, myBlocks, mySkips, sent, received] = await Promise.all([
    Promise.all(queries.map((q) => q.get())),
    db.collection('users').doc(uid).collection('blocks').select().get(),
    db.collection('users').doc(uid).collection('skips').where('at', '>', since).select().get(),
    // Anyone I already asked (pending or declined) doesn't come back.
    requests.where('from', '==', uid).select('to').limit(500).get(),
    // People who asked me show up first, marked "Wants to study with you".
    requests.where('to', '==', uid).where('status', '==', 'pending').select('from').limit(200).get(),
  ]);
  const wantsYou = new Set(received.docs.map((d) => d.get('from') as string));

  const byUid = new Map<string, DocumentSnapshot>();
  for (const r of results) for (const d of r.docs) if (d.id !== uid) byUid.set(d.id, d);
  if (byUid.size === 0) return { cards: [], filters };

  const excluded = new Set<string>([
    ...myBlocks.docs.map((d) => d.id),
    ...mySkips.docs.map((d) => d.id),
    ...sent.docs.map((d) => d.get('to') as string),
  ]);
  const ids = [...byUid.keys()].filter((id) => !excluded.has(id));
  if (ids.length === 0) return { cards: [], filters };

  const locs = await db.getAll(...ids.map((id) => db.collection('locations').doc(id)), {
    fieldMask: ['cell'],
  });
  const cells = new Map(locs.map((l) => [l.id, (l.get('cell') as string | undefined) ?? null]));
  const candidates = ids.map((id) => toCandidate(byUid.get(id)!, cells.get(id) ?? null));

  // Rank a few extra, then drop anyone who has blocked me or is already matched with me.
  const ranked = rankFeed(me, candidates, filters, excluded, FEED_SIZE * 2, wantsYou);
  if (ranked.length === 0) return { cards: [], filters };
  const theirBlocks = await db.getAll(
    ...ranked.map((c) => db.collection('users').doc(c.uid).collection('blocks').doc(uid)),
    { fieldMask: [] },
  );
  const matches = await db.getAll(...ranked.map((c) => db.collection('matches').doc(pairId(uid, c.uid))), {
    fieldMask: [],
  });
  const hidden = new Set([
    ...theirBlocks.filter((s) => s.exists).map((s) => s.ref.parent.parent!.id),
    ...matches.filter((s) => s.exists).map((s) => ranked.find((c) => pairId(uid, c.uid) === s.id)!.uid),
  ]);
  const top = ranked.filter((c) => !hidden.has(c.uid)).slice(0, FEED_SIZE);

  const cards = await Promise.all(
    top.map((c) =>
      cardFor(c.uid, byUid.get(c.uid)!.data()!, c.fit, {
        distance: c.distance,
        online: c.online,
        wantsYou: wantsYou.has(c.uid),
      }),
    ),
  );
  return { cards, filters };
});
