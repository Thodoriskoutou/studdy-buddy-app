import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Highlight } from '@/components/AppText';
import { PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { OnboardingStep } from '@/components/OnboardingStep';
import { TextField } from '@/components/TextField';
import { LEVELS, SCHOOL_TYPES, type Level, type SchoolType } from '@/features/onboarding/data';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { fonts, type as typeScale, useTheme } from '@/theme';

export default function SchoolStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [schoolType, setSchoolType] = useState<SchoolType>(draft.schoolType);
  const [school, setSchool] = useState(draft.school);
  const [programme, setProgramme] = useState(draft.programme);
  const [level, setLevel] = useState<Level>(draft.level);

  const current = SCHOOL_TYPES.find((t) => t.id === schoolType) ?? SCHOOL_TYPES[0];
  const ok = school.trim().length > 1 && programme.trim().length > 1;

  return (
    <OnboardingStep
      step={3}
      title={
        <>
          Where do you <Highlight>study</Highlight>?
        </>
      }
      canContinue={ok}
      onContinue={() => {
        update({ schoolType, school: school.trim(), programme: programme.trim(), level });
        router.push('/onboarding/photos');
      }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Type of school" style={styles.grid}>
        {SCHOOL_TYPES.map((t) => {
          const on = t.id === schoolType;
          return (
            <PressableScale
              key={t.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={t.name}
              haptic
              onPress={() => setSchoolType(t.id)}
              style={[
                styles.type,
                { backgroundColor: on ? colors.text : colors.surface, borderColor: on ? colors.text : colors.border },
              ]}>
              <Icon name={t.icon} size={20} color={on ? colors.background : colors.text} />
              <Text style={[styles.typeLabel, { color: on ? colors.background : colors.text }]} numberOfLines={2}>
                {t.name}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {/* Phase 2: search a school list instead of free text. */}
      <TextField label="School" placeholder={current.placeholder} value={school} onChangeText={setSchool} maxLength={80} />
      <TextField
        label="Programme or subject"
        placeholder="e.g. Economics"
        value={programme}
        onChangeText={setProgramme}
        maxLength={80}
      />

      <View style={styles.levels}>
        <Text style={[typeScale.caption, { color: colors.textSecondary, fontFamily: fonts.overline }]}>Level</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Level" style={styles.chips}>
          {LEVELS.map((l) => (
            <Chip key={l} label={l} selected={l === level} onPress={() => setLevel(l)} />
          ))}
        </View>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  type: {
    flexBasis: '48%',
    flexGrow: 1,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  typeLabel: { flex: 1, fontFamily: fonts.display, fontSize: 14 },
  levels: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
