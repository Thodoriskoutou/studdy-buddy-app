import { currentUid, supabase } from '@/lib/backend';
import { useLive } from '@/lib/live';

export type MyProfile = {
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
  photos: string[];
  /** ms; Pro exam boost runs until then. 0 when not boosted. */
  boostUntil: number;
  paused: boolean;
};

/** Live copy of your own public profile. */
export function useMyProfile(): { profile: MyProfile | null; loading: boolean } {
  const uid = currentUid();
  const { value, loading } = useLive<MyProfile | null>(
    [{ table: 'profiles', filter: `id=eq.${uid}` }],
    async () => {
      const { data: d, error } = await supabase.from('profiles').select('*').eq('id', uid!).maybeSingle();
      if (error) throw error;
      return d
        ? {
            firstName: d.first_name ?? '',
            age: d.age ?? 0,
            schoolType: d.school_type ?? 'other',
            school: d.school ?? '',
            programme: d.programme ?? '',
            level: d.level ?? '',
            bio: d.bio ?? '',
            strong: d.strong ?? [],
            weak: d.weak ?? [],
            tags: d.tags ?? [],
            photos: d.photos ?? [],
            boostUntil: d.boost_until ? Date.parse(d.boost_until) : 0,
            paused: d.paused === true,
          }
        : null;
    },
    [uid],
    null,
    !!uid,
  );
  return { profile: value, loading };
}
