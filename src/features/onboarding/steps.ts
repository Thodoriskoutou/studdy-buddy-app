/** Join flow from the design: one question per screen, six steps after Welcome. */
export const ONBOARDING_STEPS = [
  '/onboarding/name',
  '/onboarding/birthday',
  '/onboarding/school',
  '/onboarding/photos',
  '/onboarding/subjects',
  '/onboarding/tags',
] as const;
