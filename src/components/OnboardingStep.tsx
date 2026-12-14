import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ONBOARDING_STEPS } from '@/features/onboarding/steps';
import { gutter, minTouch, motion, type as typeScale, useTheme } from '@/theme';

type Props = {
  step: number;
  title: ReactNode;
  subtitle?: string;
  children?: ReactNode;
  continueLabel?: string;
  canContinue?: boolean;
  onContinue: () => void;
  onSkip?: () => void;
};

/**
 * One question per screen: back button, segmented progress bar, title,
 * content, and a Continue button that stays fixed at the bottom.
 */
export function OnboardingStep({
  step,
  title,
  subtitle,
  children,
  continueLabel = 'Continue',
  canContinue = true,
  onContinue,
  onSkip,
}: Props) {
  const { colors } = useTheme();
  const total = ONBOARDING_STEPS.length;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))}
            style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Icon name="back" size={20} color={colors.text} />
          </PressableScale>
          <ProgressBar step={step} total={total} />
          {onSkip ? (
            <PressableScale accessibilityRole="button" onPress={onSkip} style={styles.skip}>
              <Text style={[typeScale.label, { color: colors.link, fontFamily: 'Inter_700Bold' }]}>Skip</Text>
            </PressableScale>
          ) : null}
        </View>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.titles}>
            <Text accessibilityRole="header" style={[typeScale.display, { color: colors.text }]}>
              {title}
            </Text>
            {subtitle ? <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
          </View>
          {children}
        </ScrollView>
        <View style={styles.footer}>
          <Button label={continueLabel} trailingArrow disabled={!canContinue} onPress={onContinue} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ProgressBar({ step, total }: { step: number; total: number }) {
  return (
    <View accessible accessibilityLabel={`Step ${step} of ${total}`} style={styles.progress}>
      {Array.from({ length: total }, (_, i) => (
        <Segment key={i} filled={i < step} />
      ))}
    </View>
  );
}

/** Each segment fills by spring as you move forward (motion plan). */
function Segment({ filled }: { filled: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    fill.set(reduceMotion ? (filled ? 1 : 0) : withSpring(filled ? 1 : 0, motion.spring.progress));
  }, [filled, reduceMotion, fill]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.get() }] }));
  return (
    <View style={[styles.segment, { backgroundColor: colors.fill }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.segmentFill, { backgroundColor: colors.accent }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: gutter, paddingTop: 16 },
  back: {
    width: minTouch,
    height: minTouch,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skip: { minHeight: minTouch, minWidth: minTouch, alignItems: 'center', justifyContent: 'center' },
  progress: { flex: 1, flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 5, borderRadius: 999, overflow: 'hidden' },
  segmentFill: { borderRadius: 999, transformOrigin: 'left' },
  content: { paddingHorizontal: gutter, paddingTop: 24, paddingBottom: 24, gap: 24 },
  titles: { gap: 8 },
  footer: { paddingHorizontal: gutter, paddingTop: 12, paddingBottom: 12 },
});
