import { encodeGeohash } from '../_shared/geo.ts';
import { subjectKeys, validateEditable, validateProfile, ValidationError } from '../_shared/profile.ts';
import { ApiError, db, limit, allowed, must, rpc } from '../_shared/server.ts';

import type { Handlers } from './types.ts';

export const profileHandlers: Handlers = {
  /**
   * Finishes onboarding: re-validates the whole profile, enforces 18+ from the
   * birthdate, and writes the private account and the public card. The
   * displayed age is computed here, so nobody can edit it.
   */
  async completeOnboarding({ uid, data }) {
    await limit(`onboarding:${uid}`, 10, 3600);
    let result: ReturnType<typeof validateProfile>;
    try {
      result = validateProfile(data);
    } catch (e) {
      if (e instanceof ValidationError) {
        throw new ApiError(e.reason === 'underage' ? 'failed-precondition' : 'invalid-argument', e.message, { reason: e.reason });
      }
      throw e;
    }
    const { profile, age } = result;
    await rpc('complete_onboarding', {
      uid,
      p: { ...profile, strongKeys: subjectKeys(profile.strong), weakKeys: subjectKeys(profile.weak) },
      birth: profile.birthdate,
      years: age,
    });
    return { age };
  },

  /** Edits the public profile. Every field is validated again; age and photos are not editable here. */
  async updateProfile({ uid, data }) {
    await limit(`profile:${uid}`, 30, 3600, 'Too many changes. Try again later.');
    let p: ReturnType<typeof validateEditable>;
    try {
      p = validateEditable(data, { withBio: true });
    } catch (e) {
      if (e instanceof ValidationError) throw new ApiError('invalid-argument', e.message);
      throw e;
    }
    const rows = must(
      await db()
        .from('profiles')
        .update({
          first_name: p.firstName,
          school_type: p.schoolType,
          school: p.school,
          programme: p.programme,
          level: p.level,
          strong: p.strong,
          weak: p.weak,
          tags: p.tags,
          bio: p.bio ?? '',
          strong_keys: subjectKeys(p.strong),
          weak_keys: subjectKeys(p.weak),
          updated_at: new Date().toISOString(),
        })
        .eq('id', uid)
        .select('id'),
    );
    if (!rows || rows.length === 0) throw new ApiError('failed-precondition', 'Finish your profile first.');
    return { ok: true };
  },

  /**
   * Stores an approximate location as a ~1 km cell, which only the server can
   * read. The exact reading is never stored or returned.
   */
  async updateLocation({ uid, data }) {
    const { lat, lng } = data;
    if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new ApiError('invalid-argument', 'Location is not valid.');
    }
    // One update per 10 minutes is plenty and stops "walking around" probes.
    if (!(await allowed(`location:${uid}`, 1, 600))) return { updated: false };
    must(
      await db()
        .from('locations')
        .upsert({ id: uid, cell: encodeGeohash(lat, lng), updated_at: new Date().toISOString() }),
    );
    return { updated: true };
  },

  /** "Pause my profile": hidden from Discover; chats stay open. */
  async setPaused({ uid, data }) {
    const paused = data.paused === true;
    await limit(`pause:${uid}`, 30, 3600);
    await rpc('set_paused', { uid, pause: paused });
    return { paused };
  },
};
