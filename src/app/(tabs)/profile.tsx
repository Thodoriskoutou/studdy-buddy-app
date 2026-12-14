import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { TabScreen } from '@/components/Placeholder';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { radius, type as typeScale, useTheme, type Appearance } from '@/theme';

const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'system', label: 'Same as phone' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export default function Profile() {
  const { colors, appearance, setAppearance } = useTheme();
  const { draft } = useOnboarding();
  return (
    <TabScreen title={draft.firstName ? `Hi, ${draft.firstName}` : 'Profile'}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text accessibilityRole="header" style={[typeScale.heading, { color: colors.text }]}>
          Appearance
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Appearance" style={styles.chips}>
          {APPEARANCES.map((a) => (
            <Chip key={a.id} label={a.label} selected={appearance === a.id} onPress={() => setAppearance(a.id)} />
          ))}
        </View>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 20, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
