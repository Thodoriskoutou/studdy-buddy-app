import { config } from './config';
import { appFetch, currentUid, supabase, supabaseUrl } from './supabase';

export { currentUid, supabase };

/**
 * An error from the api function. `code` is one of the codes the app already
 * knew from Firebase (e.g. "invalid-argument", "resource-exhausted") and
 * `details.reason` says why, e.g. "quota" or "underage".
 */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: { reason?: string; nextAt?: number } | null,
  ) {
    super(message);
  }
}

/**
 * Calls one action of the `api` Edge Function (POST /functions/v1/api/<name>)
 * with the signed-in user's access token.
 */
function callable<Req, Res>(name: string) {
  return async (body: Req): Promise<{ data: Res }> => {
    const { data: auth } = await supabase.auth.getSession();
    const token = auth.session?.access_token;
    if (!token) throw new ApiError('unauthenticated', 'Sign in first.');
    let res: Response;
    try {
      res = await appFetch(`${supabaseUrl}/functions/v1/api/${name}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, apikey: config.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      });
    } catch {
      throw new ApiError('unavailable', 'You seem to be offline.');
    }
    const json = (await res.json().catch(() => null)) as
      | { data?: Res; error?: { code: string; message: string; details?: { reason?: string; nextAt?: number } | null } }
      | null;
    if (!res.ok || !json || json.error) {
      const e = json?.error;
      throw new ApiError(e?.code ?? 'internal', e?.message ?? 'Something went wrong.', e?.details);
    }
    return { data: json.data as Res };
  };
}

/** Typed api actions. Shapes must match supabase/functions/api. */
export const callables = {
  completeOnboarding: () =>
    callable<CompleteOnboardingRequest, { age: number }>('completeOnboarding'),
  updateProfile: () => callable<ProfileEdit, { ok: true }>('updateProfile'),
  processPhoto: () => callable<{ id: string }, PhotoResult>('processPhoto'),
  setPhotos: () => callable<{ order: string[] }, { removed: number }>('setPhotos'),
  photoUrls: () => callable<{ uid?: string }, { photos: SignedPhoto[]; expiresAt: number }>('photoUrls'),
  updateLocation: () => callable<{ lat: number; lng: number }, { updated: boolean }>('updateLocation'),
  discoverFeed: () => callable<{ filters: Filters }, { cards: DiscoverCard[]; filters: Filters }>('discoverFeed'),
  sendRequest: () =>
    callable<{ to: string }, { status: 'sent' } | { status: 'matched'; matchId: string }>('sendRequest'),
  listRequests: () => callable<Record<string, never>, RequestList>('listRequests'),
  revealRequest: () => callable<{ id: string }, { card: DiscoverCard }>('revealRequest'),
  respondToRequest: () =>
    callable<{ from: string; accept: boolean }, { matchId: string | null }>('respondToRequest'),
  sendMessage: () => callable<{ matchId: string; text: string }, { id: string }>('sendMessage'),
  proposeSession: () =>
    callable<{ matchId: string; at: string; place: string; learn: string; teach: string }, { id: string }>('proposeSession'),
  answerSession: () =>
    callable<{ matchId: string; messageId: string; accept: boolean }, { ok: true }>('answerSession'),
  registerPushToken: () => callable<{ token: string; platform: string }, { ok: true }>('registerPushToken'),
  removePushToken: () => callable<{ token: string }, { ok: true }>('removePushToken'),
  syncPro: () => callable<Record<string, never>, { pro: boolean }>('syncPro'),
  startBoost: () => callable<Record<string, never>, { boostUntil: number; nextAt: number }>('startBoost'),
  undoSkip: () => callable<Record<string, never>, { card: DiscoverCard | null }>('undoSkip'),
  setPaused: () => callable<{ paused: boolean }, { paused: boolean }>('setPaused'),
  listBlocked: () =>
    callable<Record<string, never>, { people: { uid: string; firstName: string; at: number | null }[] }>('listBlocked'),
  requestExport: () =>
    callable<Record<string, never>, { url: string; expiresAt: number; bytes: number }>('requestExport'),
  deleteAccount: () => callable<{ confirm: true }, { deleted: true }>('deleteAccount'),
  adminDeleteAccount: () => callable<{ uid: string }, { deleted: true }>('adminDeleteAccount'),
  listReports: () => callable<Record<string, never>, { reports: ReportItem[] }>('listReports'),
  resolveReport: () =>
    callable<{ id: string; uphold: boolean }, { suspended: boolean; upheld?: number }>('resolveReport'),
};

/** One open report in the admin review queue. */
export type ReportItem = {
  id: string;
  reason: string;
  details: string;
  createdAt: number | null;
  reported: { uid: string; firstName: string; bio: string; upheld: number };
  messages: { from: 'reporter' | 'reported'; kind: string; text: string | null; at: string | null }[];
};

/** A request you can't see yet: only what you'd swap and the school type. */
export type LockedRequest = { id: string; learn: string[]; teach: string[]; schoolType: string };

export type RequestList = {
  revealed: DiscoverCard[];
  locked: LockedRequest[];
  total: number;
  pro: boolean;
  freeRevealAvailable: boolean;
};

export type SignedPhoto = { id: string; url: string };

export type PhotoRejection = 'unreadable' | 'explicit' | 'violent' | 'limit' | 'no-profile' | 'timeout';
export type PhotoResult = { id: string; status: 'ready' } | { id: string; status: 'rejected'; reason: PhotoRejection };

export type ProfileEdit = Omit<CompleteOnboardingRequest, 'birthdate'> & { bio: string };

/** Mirrors Filters in functions/src/discover.ts. */
export type Filters = {
  maxKm: number | null;
  includeOnline: boolean;
  schoolTypes: string[];
  learn: string | null;
  /** Pro only; the server ignores these without Pro. */
  course?: string | null;
  levels?: string[];
};

export type SwapFit = { score: number; theyTeachMe: string[]; iTeachThem: string[]; sharedTags: string[] };

/** One Discover card, as returned by discoverFeed. Distance is already rounded on the server. */
export type DiscoverCard = {
  uid: string;
  firstName: string;
  age: number;
  schoolType: string;
  school: string;
  programme: string;
  level: string;
  bio: string;
  strong: string[];
  weak: string[];
  tags: string[];
  photos: SignedPhoto[];
  photoCount: number;
  fit: SwapFit;
  distance: string | null;
  online: boolean;
  /** They already asked to study with you. */
  wantsYou?: boolean;
};

export type CompleteOnboardingRequest = {
  firstName: string;
  birthdate: string;
  schoolType: string;
  school: string;
  programme: string;
  level: string;
  strong: string[];
  weak: string[];
  tags: string[];
};
