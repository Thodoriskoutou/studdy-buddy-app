import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

/** Onboarding steps slide horizontally: moving forward through a short journey. */
export default function OnboardingLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
