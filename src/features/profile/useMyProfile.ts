import { doc, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { currentUid, db } from '@/lib/firebase';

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
};

/** Live copy of your own public profile (profiles/{uid}). */
export function useMyProfile(): { profile: MyProfile | null; loading: boolean } {
  const uid = currentUid();
  const [state, setState] = useState<{ profile: MyProfile | null; loading: boolean }>({ profile: null, loading: !!uid });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db(), 'profiles', uid),
      (snap) => {
        const d = snap.data();
        setState({
          loading: false,
          profile: d
            ? {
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
              }
            : null,
        });
      },
      () => setState({ profile: null, loading: false }),
    );
  }, [uid]);
  return state;
}
