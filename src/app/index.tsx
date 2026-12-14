import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { restoreSession } from '@/lib/auth';
import { useTheme } from '@/theme';

type Route = '/welcome' | '/onboarding/name' | '/discover';

/** Decides where the app opens: Welcome, the rest of onboarding, or Discover. */
export default function Index() {
  const { colors } = useTheme();
  const [target, setTarget] = useState<Route | null>(null);

  useEffect(() => {
    let alive = true;
    restoreSession()
      .then((state) => {
        if (!alive) return;
        setTarget(state === 'ready' ? '/discover' : state === 'onboarding' ? '/onboarding/name' : '/welcome');
      })
      .catch(() => alive && setTarget('/welcome'));
    return () => {
      alive = false;
    };
  }, []);

  if (target) return <Redirect href={target} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.text} accessibilityLabel="Loading" />
    </View>
  );
}
