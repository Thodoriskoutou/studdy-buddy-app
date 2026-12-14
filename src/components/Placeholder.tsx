import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TAB_BAR_SPACE } from '@/components/FloatingTabBar';
import { LogoMark } from '@/components/Logo';
import { gutter, radius, type as typeScale, useTheme } from '@/theme';

/** A tab screen shell until its phase is built. */
export function TabScreen({ title, children }: { title: string; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function ComingSoon({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <LogoMark size={56} />
      <Text style={[typeScale.bodySmall, styles.center, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingTop: 16, paddingBottom: TAB_BAR_SPACE, gap: 20 },
  card: { borderRadius: radius.card, padding: 24, alignItems: 'center', gap: 12 },
  center: { textAlign: 'center' },
});
