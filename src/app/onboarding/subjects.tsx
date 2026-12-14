import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Highlight } from '@/components/AppText';
import { PressableScale } from '@/components/Button';
import { OnboardingStep } from '@/components/OnboardingStep';
import { MAX_SUBJECTS_EACH, POPULAR_SUBJECTS } from '@/features/onboarding/data';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { SubjectSection } from '@/features/onboarding/SubjectSection';
import { cleanSubject } from '@/features/onboarding/validate';
import { fonts, minTouch, radius, type as typeScale, useTheme } from '@/theme';

type Side = 'strong' | 'weak';

export default function SubjectsStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [strong, setStrong] = useState<string[]>(draft.strong);
  const [weak, setWeak] = useState<string[]>(draft.weak);

  const taken = (s: string) => [...strong, ...weak].some((x) => x.toLowerCase() === s.toLowerCase());

  function add(side: Side, raw: string) {
    const s = cleanSubject(raw);
    if (!s || taken(s)) return;
    if (side === 'strong' && strong.length < MAX_SUBJECTS_EACH) setStrong([...strong, s]);
    if (side === 'weak' && weak.length < MAX_SUBJECTS_EACH) setWeak([...weak, s]);
  }

  const suggestions = POPULAR_SUBJECTS.filter((s) => !taken(s)).slice(0, 3);

  return (
    <OnboardingStep
      step={5}
      title={
        <>
          Teach and <Highlight>learn</Highlight>
        </>
      }
      subtitle="Add at least one subject you can help with and one you want help in."
      canContinue={strong.length > 0 && weak.length > 0}
      onContinue={() => {
        update({ strong, weak });
        router.push('/onboarding/tags');
      }}>
      <SubjectSection
        side="strong"
        items={strong}
        onRemove={(s) => setStrong(strong.filter((x) => x !== s))}
        onAdd={(s) => add('strong', s)}
      />
      <SubjectSection
        side="weak"
        items={weak}
        onRemove={(s) => setWeak(weak.filter((x) => x !== s))}
        onAdd={(s) => add('weak', s)}
      />

      {suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={[typeScale.caption, { color: colors.textSecondary, fontFamily: fonts.overline }]}>Popular picks</Text>
          {suggestions.map((s) => (
            <Animated.View
              key={s}
              entering={FadeIn}
              exiting={FadeOut}
              layout={LinearTransition}
              style={[styles.suggestion, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.suggestionName, { color: colors.text }]}>{s}</Text>
              <SmallButton label="Teach" color={colors.teach} bg={colors.teachBg} onPress={() => add('strong', s)} subject={s} />
              <SmallButton label="Learn" color={colors.learn} bg={colors.learnBg} onPress={() => add('weak', s)} subject={s} />
            </Animated.View>
          ))}
        </View>
      ) : null}
    </OnboardingStep>
  );
}

function SmallButton({ label, color, bg, onPress, subject }: { label: string; color: string; bg: string; onPress: () => void; subject: string }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label} ${subject}`}
      haptic
      onPress={onPress}
      style={[styles.small, { backgroundColor: bg }]}>
      <Text style={[typeScale.label, { color, fontFamily: fonts.overline }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  suggestions: { gap: 8 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
  },
  suggestionName: { flex: 1, fontFamily: fonts.display, fontSize: 15 },
  small: { minHeight: 40, minWidth: minTouch, paddingHorizontal: 12, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
});
