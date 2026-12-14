import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Highlight } from '@/components/AppText';
import { PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { OnboardingStep } from '@/components/OnboardingStep';
import { MAX_SUBJECTS_EACH, POPULAR_SUBJECTS } from '@/features/onboarding/data';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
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

function SubjectSection({
  side,
  items,
  onRemove,
  onAdd,
}: {
  side: Side;
  items: string[];
  onRemove: (s: string) => void;
  onAdd: (s: string) => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const teach = side === 'strong';
  const fg = teach ? colors.teach : colors.learn;
  const bg = teach ? colors.teachBg : colors.learnBg;
  const border = teach ? colors.teachBorder : colors.learnBorder;
  const full = items.length >= MAX_SUBJECTS_EACH;

  function submit() {
    onAdd(text);
    setText('');
  }

  return (
    <View style={[styles.section, { backgroundColor: bg }]}>
      <View style={styles.sectionTitle}>
        <Icon name={teach ? 'teach' : 'learn'} size={18} color={fg} strokeWidth={2.6} />
        <Text accessibilityRole="header" style={[typeScale.heading, { color: fg }]}>
          {teach ? 'I can teach' : 'I want to learn'}
        </Text>
      </View>
      {items.length > 0 ? (
        <View style={styles.chips}>
          {items.map((s) => (
            <Animated.View key={s} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
              <Chip label={s} kind={teach ? 'teach' : 'learn'} removable onPress={() => onRemove(s)} />
            </Animated.View>
          ))}
        </View>
      ) : null}
      {!full ? (
        <View style={[styles.addRow, { backgroundColor: colors.surface, borderColor: border }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={teach ? 'Add a subject you can teach' : 'Add a subject you want to learn'}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={teach ? 'Add a subject you can teach' : 'Add a subject you want to learn'}
            returnKeyType="done"
            onSubmitEditing={submit}
            maxLength={60}
            style={[styles.addInput, { color: colors.text }]}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Add subject"
            disabled={!cleanSubject(text)}
            onPress={submit}
            style={styles.addButton}>
            <Icon name="plus" size={20} color={cleanSubject(text) ? fg : colors.textSecondary} />
          </PressableScale>
        </View>
      ) : (
        <Text style={[typeScale.caption, { color: fg }]}>That’s the maximum of {MAX_SUBJECTS_EACH}.</Text>
      )}
    </View>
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
  section: { borderRadius: 22, padding: 16, gap: 12 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.chip, paddingLeft: 12 },
  addInput: { flex: 1, minHeight: minTouch, fontFamily: fonts.label, fontSize: 14 },
  addButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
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
