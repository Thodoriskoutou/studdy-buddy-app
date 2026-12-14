import { callables, type CompleteOnboardingRequest } from '@/lib/firebase';

import type { ProfileDraft } from './OnboardingContext';

export function toRequest(draft: ProfileDraft): CompleteOnboardingRequest {
  if (!draft.birthdate) throw new Error('Birthday missing');
  return {
    firstName: draft.firstName,
    birthdate: draft.birthdate,
    schoolType: draft.schoolType,
    school: draft.school,
    programme: draft.programme,
    level: draft.level,
    strong: draft.strong,
    weak: draft.weak,
    tags: draft.tags,
  };
}

export type SubmitError = 'underage' | 'invalid' | 'network';

/**
 * Sends the finished draft to the `completeOnboarding` function, which re-checks
 * everything (18+ included) and writes users/{uid} and profiles/{uid}.
 * Photos are uploaded in phase 3 through the photo pipeline.
 */
export async function submitProfile(draft: ProfileDraft): Promise<{ ok: true } | { ok: false; error: SubmitError }> {
  try {
    await callables.completeOnboarding()(toRequest(draft));
    return { ok: true };
  } catch (e) {
    const code = (e as { code?: string; details?: { reason?: string } }).code ?? '';
    const reason = (e as { details?: { reason?: string } }).details?.reason;
    if (reason === 'underage') return { ok: false, error: 'underage' };
    if (code.includes('invalid-argument') || code.includes('failed-precondition')) return { ok: false, error: 'invalid' };
    return { ok: false, error: 'network' };
  }
}
