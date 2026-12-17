import {
  DEMO_EMAIL,
  DEMO_UID,
  changed,
  loadState,
  newMatch,
  resetState,
  type DemoState,
  type MessageRow,
  type ProfileRow,
} from './store';

/**
 * A pretend Supabase for the demo account. The Supabase client and the api
 * calls send their requests here instead of the network (see supabase.ts and
 * backend.ts), so the screens run exactly the code they run for real
 * accounts. It answers the auth, table, rpc, storage and api routes the app
 * uses, with the same shapes as the real server.
 */

class DemoError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> | null = null,
  ) {
    super(message);
  }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const now = () => new Date().toISOString();
const dayKey = () => new Date().toISOString().slice(0, 10);
const newId = () => `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function b64url(s: string) {
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const USER = {
  id: DEMO_UID,
  aud: 'authenticated',
  role: 'authenticated',
  email: DEMO_EMAIL,
  app_metadata: { provider: 'demo', providers: ['demo'] },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};

/** A demo session. The token is not signed: only this pretend server ever reads it. */
export function demoSession() {
  const exp = Math.floor(Date.now() / 1000) + 365 * 24 * 3600;
  const token = [
    b64url(JSON.stringify({ alg: 'none', typ: 'JWT' })),
    b64url(JSON.stringify({ sub: DEMO_UID, role: 'authenticated', aud: 'authenticated', email: DEMO_EMAIL, exp })),
    'demo',
  ].join('.');
  return { access_token: token, refresh_token: 'demo-refresh', token_type: 'bearer', expires_in: exp - Math.floor(Date.now() / 1000), expires_at: exp, user: USER };
}

// ---- helpers over the demo state -------------------------------------------

const me = (s: DemoState) => s.profiles.find((p) => p.id === DEMO_UID) ?? null;
const profile = (s: DemoState, uid: string) => s.profiles.find((p) => p.id === uid) ?? null;
const isBlocked = (s: DemoState, uid: string) => s.blocked.some((b) => b.uid === uid);
const isPro = (s: DemoState) => s.entitlements.pro && (!s.entitlements.expires_at || Date.parse(s.entitlements.expires_at) > Date.now());
const lower = (l: string[]) => new Set(l.map((x) => x.trim().toLowerCase()));

function fit(mine: ProfileRow, them: ProfileRow) {
  const myWeak = lower(mine.weak);
  const theirWeak = lower(them.weak);
  const myTags = lower(mine.tags);
  const theyTeachMe = them.strong.filter((x) => myWeak.has(x.toLowerCase()));
  const iTeachThem = mine.strong.filter((x) => theirWeak.has(x.toLowerCase()));
  const sharedTags = them.tags.filter((t) => myTags.has(t.toLowerCase()));
  let score =
    0.42 * Math.min(1, theyTeachMe.length / Math.max(1, Math.min(mine.weak.length, 3))) +
    0.42 * Math.min(1, iTeachThem.length / Math.max(1, Math.min(them.weak.length, 3))) +
    0.1 * Math.min(1, sharedTags.length / 3);
  if (theyTeachMe.length && iTeachThem.length) score = Math.max(score, 0.6);
  else score = Math.min(score, 0.55);
  return { score: Math.round(Math.min(1, score) * 100), theyTeachMe, iTeachThem, sharedTags };
}

function card(s: DemoState, them: ProfileRow) {
  const mine = me(s)!;
  const n = parseInt(them.id.slice(-3), 10) || 1;
  return {
    uid: them.id,
    firstName: them.first_name,
    age: them.age,
    schoolType: them.school_type,
    school: them.school,
    programme: them.programme,
    level: them.level,
    bio: them.bio,
    strong: them.strong,
    weak: them.weak,
    tags: them.tags,
    photos: [],
    photoCount: 0,
    fit: fit(mine, them),
    distance: them.school_type === 'online' ? null : `${(n % 7) + 1} km away`,
    online: them.school_type === 'online',
    wantsYou: s.requests.some((r) => r.from_uid === them.id && r.status === 'pending') || undefined,
  };
}

function matchWith(s: DemoState, uid: string) {
  return s.matches.find((m) => m.status === 'active' && (m.member_a === uid || m.member_b === uid)) ?? null;
}

function createMatch(s: DemoState, them: ProfileRow) {
  const existing = matchWith(s, them.id);
  if (existing) return existing.id;
  const m = newMatch(me(s)!, them, newId());
  s.matches.unshift(m);
  for (const r of s.requests) if (r.from_uid === them.id && r.status === 'pending') r.status = 'accepted';
  changed('matches', 'requests');
  return m.id;
}

function post(s: DemoState, matchId: string, sender: string, msg: Pick<MessageRow, 'kind' | 'text' | 'session'>, preview: string) {
  const m = s.matches.find((x) => x.id === matchId && x.status === 'active');
  if (!m) throw new DemoError('failed-precondition', 'This chat is closed.');
  const row: MessageRow = { id: newId(), match_id: matchId, sender, flag: null, created_at: now(), ...msg };
  s.messages.push(row);
  m.last_message = { text: preview, sender, kind: msg.kind };
  m.last_activity_at = row.created_at;
  m.message_count += 1;
  changed('messages', 'matches');
  return row;
}

const REPLIES = [
  'Sounds good 👍',
  'Perfect, see you then!',
  'Haha yes, exactly.',
  'Can you send me the exercises from last week?',
  'I’m free after 5 most days.',
];

/** The other person answers a moment later, so the chat feels alive in the demo. */
function replyLater(matchId: string, to: MessageRow) {
  setTimeout(async () => {
    const s = await loadState();
    const m = s.matches.find((x) => x.id === matchId && x.status === 'active');
    if (!m) return;
    const other = m.member_a === DEMO_UID ? m.member_b : m.member_a;
    if (to.kind === 'session' && to.session) {
      to.session.status = 'accepted';
      changed('messages');
      post(s, matchId, other, { kind: 'text', text: 'Accepted! See you there 📚', session: null }, 'See you there');
    } else {
      const text = REPLIES[s.messages.length % REPLIES.length];
      post(s, matchId, other, { kind: 'text', text, session: null }, text);
    }
  }, 1800);
}

// ---- api actions (POST /functions/v1/api/<name>) -----------------------------

type Body = Record<string, unknown>;
type Action = (s: DemoState, body: Body) => unknown;

function ageFrom(birthdate: string) {
  const b = new Date(birthdate);
  const t = new Date();
  let age = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) age--;
  return age;
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const api: Record<string, Action> = {
  completeOnboarding(s, b) {
    const age = ageFrom(String(b.birthdate ?? ''));
    if (!Number.isFinite(age)) throw new DemoError('invalid-argument', 'Birthday is not valid.', { reason: 'invalid' });
    if (age < 18) throw new DemoError('failed-precondition', 'You must be 18 or older.', { reason: 'underage' });
    const row: ProfileRow = {
      id: DEMO_UID,
      first_name: String(b.firstName ?? ''),
      age,
      school_type: String(b.schoolType ?? 'other'),
      school: String(b.school ?? ''),
      programme: String(b.programme ?? ''),
      level: String(b.level ?? ''),
      bio: '',
      strong: strings(b.strong),
      weak: strings(b.weak),
      tags: strings(b.tags),
      photos: [],
      boost_until: null,
      paused: false,
    };
    s.profiles = [row, ...s.profiles.filter((p) => p.id !== DEMO_UID)];
    changed('profiles');
    return { age };
  },
  updateProfile(s, b) {
    const p = me(s);
    if (!p) throw new DemoError('failed-precondition', 'Finish your profile first.');
    Object.assign(p, {
      first_name: String(b.firstName ?? p.first_name),
      school_type: String(b.schoolType ?? p.school_type),
      school: String(b.school ?? p.school),
      programme: String(b.programme ?? p.programme),
      level: String(b.level ?? p.level),
      bio: String(b.bio ?? p.bio),
      strong: b.strong ? strings(b.strong) : p.strong,
      weak: b.weak ? strings(b.weak) : p.weak,
      tags: b.tags ? strings(b.tags) : p.tags,
    });
    changed('profiles');
    return { ok: true };
  },
  processPhoto(s, b) {
    const p = me(s);
    const photoId = String(b.id ?? '');
    if (!p) return { id: photoId, status: 'rejected', reason: 'no-profile' };
    if (p.photos.length >= 6) return { id: photoId, status: 'rejected', reason: 'limit' };
    p.photos.push(photoId);
    changed('profiles');
    return { id: photoId, status: 'ready' };
  },
  setPhotos(s, b) {
    const p = me(s);
    if (!p) throw new DemoError('failed-precondition', 'Finish your profile first.');
    const order = strings(b.order).filter((x) => p.photos.includes(x));
    const removed = p.photos.length - order.length;
    p.photos = order;
    changed('profiles');
    return { removed };
  },
  photoUrls(s, b) {
    const uid = typeof b.uid === 'string' ? b.uid : DEMO_UID;
    const ids = uid === DEMO_UID ? (me(s)?.photos ?? []) : [];
    return { photos: ids.flatMap((x) => (s.photoUris[x] ? [{ id: x, url: s.photoUris[x] }] : [])), expiresAt: Date.now() + 15 * 60_000 };
  },
  updateLocation: () => ({ updated: true }),
  discoverFeed(s, b) {
    const mine = me(s);
    if (!mine) throw new DemoError('failed-precondition', 'Finish your profile first.');
    const f = (b.filters ?? {}) as { includeOnline?: boolean; schoolTypes?: string[]; learn?: string | null };
    const asked = new Set(s.requests.filter((r) => r.from_uid === DEMO_UID).map((r) => r.to_uid));
    const cards = s.profiles
      .filter((p) => p.id !== DEMO_UID && !p.paused)
      .filter((p) => !s.skipped.includes(p.id) && !isBlocked(s, p.id) && !matchWith(s, p.id) && !asked.has(p.id))
      .filter((p) => f.includeOnline !== false || p.school_type !== 'online')
      .filter((p) => !f.schoolTypes?.length || f.schoolTypes.includes(p.school_type))
      .filter((p) => !f.learn || lower(p.strong).has(f.learn.toLowerCase()))
      .map((p) => card(s, p))
      .sort((a, z) => z.fit.score - a.fit.score);
    return { cards, filters: b.filters ?? {} };
  },
  sendRequest(s, b) {
    const to = String(b.to ?? '');
    const them = profile(s, to);
    if (!them || to === DEMO_UID) throw new DemoError('not-found', 'This profile isn’t available.');
    if (isBlocked(s, to)) throw new DemoError('failed-precondition', 'You blocked this person.');
    const theyAsked = s.requests.some((r) => r.from_uid === to && r.status === 'pending');
    if (theyAsked || s.likesMe.includes(to)) return { status: 'matched', matchId: createMatch(s, them) };
    s.requests.push({ id: newId(), from_uid: DEMO_UID, to_uid: to, status: 'pending', revealed: true });
    changed('requests');
    return { status: 'sent' };
  },
  listRequests(s) {
    const pro = isPro(s);
    const pending = s.requests.filter((r) => r.to_uid === DEMO_UID && r.status === 'pending' && !isBlocked(s, r.from_uid));
    const revealed = pending
      .filter((r) => pro || r.revealed)
      .flatMap((r) => {
        const p = profile(s, r.from_uid);
        return p ? [card(s, p)] : [];
      });
    const mine = me(s)!;
    const locked = pending
      .filter((r) => !(pro || r.revealed))
      .flatMap((r) => {
        const p = profile(s, r.from_uid);
        if (!p) return [];
        const f = fit(mine, p);
        return [{ id: r.id, learn: f.theyTeachMe.slice(0, 2), teach: f.iTeachThem.slice(0, 2), schoolType: p.school_type }];
      });
    return { revealed, locked, total: pending.length, pro, freeRevealAvailable: !pro && s.lastRevealDay !== dayKey() };
  },
  revealRequest(s, b) {
    const r = s.requests.find((x) => x.id === b.id && x.to_uid === DEMO_UID && x.status === 'pending');
    const p = r && profile(s, r.from_uid);
    if (!r || !p) throw new DemoError('not-found', 'This request isn’t available any more.');
    if (!isPro(s)) {
      if (s.lastRevealDay === dayKey()) throw new DemoError('resource-exhausted', 'You’ve used today’s free reveal.', { reason: 'quota' });
      s.lastRevealDay = dayKey();
    }
    r.revealed = true;
    changed('requests');
    return { card: card(s, p) };
  },
  respondToRequest(s, b) {
    const from = String(b.from ?? '');
    const r = s.requests.find((x) => x.from_uid === from && x.to_uid === DEMO_UID && x.status === 'pending');
    const them = profile(s, from);
    if (!r || !them) return { matchId: null };
    if (b.accept !== true) {
      r.status = 'declined';
      changed('requests', 'matches');
      return { matchId: null };
    }
    return { matchId: createMatch(s, them) };
  },
  sendMessage(s, b) {
    const text = String(b.text ?? '').trim().slice(0, 2000);
    if (!text) throw new DemoError('invalid-argument', 'Write a message first.');
    const matchId = String(b.matchId ?? '');
    const row = post(s, matchId, DEMO_UID, { kind: 'text', text, session: null }, text);
    replyLater(matchId, row);
    return { id: row.id };
  },
  proposeSession(s, b) {
    const matchId = String(b.matchId ?? '');
    const session = { at: String(b.at), place: String(b.place ?? ''), learn: String(b.learn ?? ''), teach: String(b.teach ?? ''), status: 'proposed' as const };
    const row = post(s, matchId, DEMO_UID, { kind: 'session', text: null, session }, 'Proposed a study session');
    replyLater(matchId, row);
    return { id: row.id };
  },
  answerSession(s, b) {
    const msg = s.messages.find((m) => m.id === b.messageId && m.match_id === b.matchId);
    if (!msg?.session || msg.sender === DEMO_UID) throw new DemoError('failed-precondition', 'You can’t answer this session.');
    msg.session.status = b.accept === true ? 'accepted' : 'declined';
    changed('messages');
    return { ok: true };
  },
  registerPushToken: () => ({ ok: true }),
  removePushToken: () => ({ ok: true }),
  syncPro: (s) => ({ pro: isPro(s) }),
  startBoost(s) {
    if (!isPro(s)) throw new DemoError('permission-denied', 'Exam boost is part of Pro.');
    const p = me(s)!;
    const until = Date.now() + 24 * 3600_000;
    p.boost_until = new Date(until).toISOString();
    changed('profiles');
    return { boostUntil: until, nextAt: Date.now() + 7 * 24 * 3600_000 };
  },
  undoSkip(s) {
    if (!isPro(s)) throw new DemoError('permission-denied', 'Undo is part of Pro.');
    const last = s.skipped.pop();
    const p = last ? profile(s, last) : null;
    changed('profiles');
    return { card: p ? card(s, p) : null };
  },
  setPaused(s, b) {
    const paused = b.paused === true;
    s.settings.paused = paused;
    const p = me(s);
    if (p) p.paused = paused;
    changed('accounts', 'profiles');
    return { paused };
  },
  listBlocked: (s) => ({
    people: s.blocked.map((x) => ({ uid: x.uid, firstName: profile(s, x.uid)?.first_name ?? 'Someone', at: x.at })),
  }),
  requestExport() {
    throw new DemoError('unavailable', 'Data export isn’t available for the demo account.');
  },
  async deleteAccount() {
    // Next "Try the demo" starts with onboarding, so that flow can be tested too.
    await resetState(true);
    return { deleted: true };
  },
  adminDeleteAccount() {
    throw new DemoError('permission-denied', 'Only admins can do this.');
  },
  listReports: () => ({ reports: [] }),
  resolveReport() {
    throw new DemoError('permission-denied', 'Only admins can do this.');
  },
};

// ---- rpc (POST /rest/v1/rpc/<fn>) ---------------------------------------------

const rpc: Record<string, Action> = {
  pending_request_count: (s) => s.requests.filter((r) => r.to_uid === DEMO_UID && r.status === 'pending' && !isBlocked(s, r.from_uid)).length,
  mark_read(s, b) {
    const m = s.matches.find((x) => x.id === b.match);
    if (m) {
      m.read[DEMO_UID] = now();
      changed('matches');
    }
    return null;
  },
  set_push_setting(s, b) {
    s.settings.push = b.enabled === true;
    changed('accounts');
    return null;
  },
  skip_person(s, b) {
    const uid = String(b.other);
    s.skipped = [...s.skipped.filter((x) => x !== uid), uid];
    changed('profiles');
    return null;
  },
  block_person(s, b) {
    const uid = String(b.other);
    if (!isBlocked(s, uid)) s.blocked.push({ uid, at: Date.now() });
    for (const m of s.matches) if (m.member_a === uid || m.member_b === uid) m.status = 'closed';
    changed('matches', 'requests');
    return null;
  },
  unblock_person(s, b) {
    s.blocked = s.blocked.filter((x) => x.uid !== b.other);
    changed('matches');
    return null;
  },
  report_person(s, b) {
    if (b.also_block === true) rpc.block_person(s, { other: b.reported });
    return null;
  },
};

// ---- tables (GET /rest/v1/<table>?...) ----------------------------------------

type Row = Record<string, unknown>;

function rows(s: DemoState, table: string): Row[] {
  switch (table) {
    case 'profiles':
      // Like row level security: your own profile and people you're matched with.
      return s.profiles.filter((p) => p.id === DEMO_UID || matchWith(s, p.id));
    case 'matches':
      return s.matches;
    case 'messages':
      return s.messages;
    case 'entitlements':
      return [{ id: DEMO_UID, ...s.entitlements }];
    case 'accounts':
      return [{ id: DEMO_UID, settings: s.settings }];
    default:
      return [];
  }
}

const matches = (row: Row, col: string, op: string, value: string) => {
  const v = row[col];
  if (op === 'eq') return String(v) === value;
  if (op === 'neq') return String(v) !== value;
  if (op === 'in') return value.replace(/^\(|\)$/g, '').split(',').includes(String(v));
  return true;
};

/** Query string → pairs, by hand (React Native's URL has no full searchParams). */
function queryPairs(query: string): [string, string][] {
  return query
    .replace(/^\?/, '')
    .split('&')
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf('=');
      const decode = (x: string) => decodeURIComponent(x.replace(/\+/g, ' '));
      return at === -1 ? [decode(part), ''] : [decode(part.slice(0, at)), decode(part.slice(at + 1))];
    });
}

function select(s: DemoState, table: string, params: [string, string][]): Row[] {
  let out = rows(s, table);
  let order: { col: string; desc: boolean } | null = null;
  let limit = Infinity;
  for (const [key, value] of params) {
    if (key === 'select' || key === 'offset') continue;
    if (key === 'limit') limit = Number(value);
    else if (key === 'order') {
      const [col, dir] = value.split('.');
      order = { col, desc: dir === 'desc' };
    } else if (key === 'or') {
      const parts = value.replace(/^\(|\)$/g, '').split(',').map((p) => p.split('.'));
      out = out.filter((r) => parts.some(([col, op, ...v]) => matches(r, col, op, v.join('.'))));
    } else {
      const [op, ...v] = value.split('.');
      out = out.filter((r) => matches(r, key, op, v.join('.')));
    }
  }
  if (order) {
    const { col, desc } = order;
    out = [...out].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (desc ? -1 : 1));
  }
  return out.slice(0, limit);
}

// ---- the fetch ------------------------------------------------------------------

/** Stands in for fetch() while the demo account is signed in. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const [path, query = ''] = href.replace(/^[a-z]+:\/\/[^/]+/i, '').split('?');
  const method = (init?.method ?? 'GET').toUpperCase();
  let body: Body = {};
  if (typeof init?.body === 'string') {
    try {
      body = JSON.parse(init.body) as Body;
    } catch {
      body = {};
    }
  }
  const s = await loadState();

  try {
    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/logout')) return new Response(null, { status: 204 });
      if (path.endsWith('/user')) return json(USER);
      if (path.endsWith('/token')) return json(demoSession());
      return json({ error: 'not_available', msg: 'Not available in the demo.' }, 400);
    }
    if (path.startsWith('/functions/v1/api/')) {
      const name = path.split('/').pop() ?? '';
      const action = Object.hasOwn(api, name) ? api[name] : undefined;
      if (!action) throw new DemoError('not-found', 'Unknown action.');
      return json({ data: (await action(s, body)) ?? null });
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.split('/').pop() ?? '';
      const handler = Object.hasOwn(rpc, fn) ? rpc[fn] : undefined;
      if (!handler) return json({ message: `Unknown function ${fn}` }, 404);
      return json(handler(s, body) ?? null);
    }
    if (path.startsWith('/rest/v1/')) {
      const table = path.split('/').pop() ?? '';
      if (method !== 'GET') return json({ message: 'Read only in the demo.' }, 403);
      return json(select(s, table, queryPairs(query)));
    }
    if (path.startsWith('/storage/v1/')) {
      return json({ Key: path.replace('/storage/v1/object/', ''), Id: newId() });
    }
    return json({ message: 'Not found' }, 404);
  } catch (e) {
    if (e instanceof DemoError) return json({ error: { code: e.code, message: e.message, details: e.details } }, 400);
    return json({ error: { code: 'internal', message: 'Something went wrong.' } }, 500);
  }
}

/** Remembers which local file a demo photo came from, so it can be shown back. */
export async function rememberDemoPhoto(photoId: string, localUri: string) {
  const s = await loadState();
  s.photoUris[photoId] = localUri;
  changed('profiles');
}
