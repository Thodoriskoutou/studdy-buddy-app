/**
 * The Study Buddy api: one Edge Function, one route per action
 * (POST /functions/v1/api/<name>), replacing the Firebase callable functions.
 *
 * Every request must carry the caller's Supabase access token. The token is
 * verified here (verify_jwt is off for this function so it also works with
 * Supabase's newer signing keys), and identity never comes from the body.
 * Suspended or deleting accounts can't call anything.
 */
import { ApiError, db } from '../_shared/server.ts';

import { accountHandlers } from './account.ts';
import { discoverHandlers } from './discover.ts';
import { moderationHandlers } from './moderation.ts';
import { photoHandlers } from './photos.ts';
import { profileHandlers } from './profile.ts';
import { socialHandlers } from './social.ts';
import type { Handlers } from './types.ts';

const handlers: Handlers = {
  ...profileHandlers,
  ...photoHandlers,
  ...discoverHandlers,
  ...socialHandlers,
  ...accountHandlers,
  ...moderationHandlers,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const fail = (e: ApiError) => json({ error: { code: e.code, message: e.message, details: e.details ?? null } }, e.status);

async function callerOf(req: Request): Promise<string> {
  const token = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  if (!token) throw new ApiError('unauthenticated', 'Sign in first.');
  const { data, error } = await db().auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims?.sub || claims.role !== 'authenticated' || claims.is_anonymous === true) {
    throw new ApiError('unauthenticated', 'Sign in first.');
  }
  return claims.sub;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const name = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const handler = Object.hasOwn(handlers, name) ? handlers[name] : undefined;
  if (!handler) return fail(new ApiError('not-found', 'Unknown action.'));

  try {
    const uid = await callerOf(req);
    const { data: account } = await db().from('accounts').select('status').eq('id', uid).maybeSingle();
    if (account?.status === 'suspended') throw new ApiError('permission-denied', 'This account is suspended.');
    if (account?.status === 'deleting') throw new ApiError('permission-denied', 'This account is being deleted.');

    const body = await req.json().catch(() => ({}));
    const data = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    return json({ data: (await handler({ uid, data })) ?? null });
  } catch (e) {
    if (e instanceof ApiError) return fail(e);
    console.error(`api/${name} failed`, e instanceof Error ? e.stack : String(e));
    return fail(new ApiError('internal', 'Something went wrong. Try again.'));
  }
});
