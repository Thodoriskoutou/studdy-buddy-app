import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Level, SchoolType } from './data';

/**
 * The profile draft built up during onboarding. Kept in memory only for now;
 * phase 2 writes it to Firestore (`users/{uid}` for the birthdate,
 * `profiles/{uid}` for the public card) after sign-in.
 */
export type ProfileDraft = {
  firstName: string;
  birthdate: string | null; // ISO yyyy-mm-dd, never shown to others
  schoolType: SchoolType;
  school: string;
  programme: string;
  level: Level;
  photos: string[]; // local URIs until uploaded
  strong: string[]; // can teach
  weak: string[]; // wants to learn
  tags: string[];
};

const initialDraft: ProfileDraft = {
  firstName: '',
  birthdate: null,
  schoolType: 'university',
  school: '',
  programme: '',
  level: "Bachelor's",
  photos: [],
  strong: [],
  weak: [],
  tags: [],
};

type Ctx = {
  draft: ProfileDraft;
  update: (patch: Partial<ProfileDraft>) => void;
  reset: () => void;
};

const OnboardingContext = createContext<Ctx | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<ProfileDraft>(initialDraft);
  const value = useMemo<Ctx>(
    () => ({
      draft,
      update: (patch) => setDraft((d) => ({ ...d, ...patch })),
      reset: () => setDraft(initialDraft),
    }),
    [draft],
  );
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): Ctx {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used inside OnboardingProvider');
  return ctx;
}
