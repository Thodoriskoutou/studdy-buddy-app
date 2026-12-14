import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Highlight } from '@/components/AppText';
import { PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { OnboardingStep } from '@/components/OnboardingStep';
import { TAG_GROUPS } from '@/features/onboarding/data';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { fonts, minTouch, radius, type as typeScale, useTheme } from '@/theme';

const SHOWN_PER_GROUP = 6;

export default function TagsStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [on, setOn] = useState<Set<string>>(new Set(draft.tags));
  const [open, setOpen] = useState<Record<string, boolean>>({});

  function toggle(tag: string) {
    setOn((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }

  function finish(tags: string[]) {
    update({ tags });
    // Phase 2: save the profile to Firestore here, then go to Discover.
    router.replace('/discover');
  }

  const count = on.size;

  return (
    <OnboardingStep
      step={6}
      title={
        <>
          Add a few <Highlight>tags</Highlight>
        </>
      }
      subtitle="Optional. Helps us find people you'll enjoy studying with."
      continueLabel={count > 0 ? `Start discovering · ${count} ${count === 1 ? 'tag' : 'tags'}` : 'Start discovering'}
      onContinue={() => finish([...on])}
      onSkip={() => finish([])}>
      {TAG_GROUPS.map((g) => {
        const expanded = open[g.title];
        const shown = expanded ? g.tags : g.tags.filter((t, i) => i < SHOWN_PER_GROUP || on.has(t));
        const rest = g.tags.length - shown.length;
        return (
          <View key={g.title} style={styles.group}>
            <Text accessibilityRole="header" style={[typeScale.heading, { color: colors.text }]}>
              {g.title}
            </Text>
            <View style={styles.chips}>
              {shown.map((t) => (
                <Chip key={t} label={t} selected={on.has(t)} onPress={() => toggle(t)} />
              ))}
              {rest > 0 ? (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`Show ${rest} more ${g.title} tags`}
                  onPress={() => setOpen({ ...open, [g.title]: true })}
                  style={[styles.more, { borderColor: colors.border }]}>
                  <Icon name="plus" size={14} color={colors.textSecondary} />
                  <Text style={[typeScale.label, { color: colors.textSecondary, fontFamily: fonts.overline }]}>{rest} more</Text>
                </PressableScale>
              ) : null}
            </View>
          </View>
        );
      })}
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  more: {
    minHeight: 38,
    minWidth: minTouch,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
