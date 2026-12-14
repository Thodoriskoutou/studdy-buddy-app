import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Highlight } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { OnboardingStep } from '@/components/OnboardingStep';
import { TextField } from '@/components/TextField';
import { checkBirthday } from '@/features/onboarding/age';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { fonts, radius, type as typeScale, useTheme } from '@/theme';

export default function BirthdayStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [initY, initM, initD] = draft.birthdate?.split('-') ?? ['', '', ''];
  const [day, setDay] = useState(initD);
  const [month, setMonth] = useState(initM);
  const [year, setYear] = useState(initY);
  const monthRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);

  const result = checkBirthday(day, month, year);
  const digits = (s: string, n: number) => s.replace(/[^0-9]/g, '').slice(0, n);

  const bigInput = { textAlign: 'center' as const, fontFamily: fonts.display, fontSize: 24 };

  return (
    <OnboardingStep
      step={2}
      title={
        <>
          When’s your <Highlight>birthday</Highlight>?
        </>
      }
      subtitle="Study Buddy is for people aged 18 and over. Only your age is shown, never the date."
      canContinue={result.status === 'adult'}
      onContinue={() => {
        if (result.status !== 'adult') return;
        update({ birthdate: result.isoDate });
        router.push('/onboarding/school');
      }}>
      <View style={styles.row}>
        <TextField
          label="Day"
          big
          style={styles.flex1}
          inputStyle={bigInput}
          value={day}
          placeholder="DD"
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(t) => {
            const v = digits(t, 2);
            setDay(v);
            if (v.length === 2) monthRef.current?.focus();
          }}
        />
        <TextField
          ref={monthRef}
          label="Month"
          big
          style={styles.flex1}
          inputStyle={bigInput}
          value={month}
          placeholder="MM"
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(t) => {
            const v = digits(t, 2);
            setMonth(v);
            if (v.length === 2) yearRef.current?.focus();
          }}
        />
        <TextField
          ref={yearRef}
          label="Year"
          big
          style={styles.flexYear}
          inputStyle={bigInput}
          value={year}
          placeholder="YYYY"
          keyboardType="number-pad"
          maxLength={4}
          onChangeText={(t) => setYear(digits(t, 4))}
        />
      </View>

      {result.status === 'adult' ? (
        <Animated.View entering={FadeIn} style={[styles.note, { backgroundColor: colors.teachBg }]}>
          <Icon name="check" size={18} color={colors.teach} />
          <Text style={[typeScale.label, styles.noteText, { color: colors.teach }]}>
            You’ll show as <Text style={{ fontFamily: fonts.overline }}>{result.age}</Text>. You can’t change your birthday
            later, so check it’s right.
          </Text>
        </Animated.View>
      ) : null}
      {result.status === 'minor' ? (
        <Animated.View
          entering={FadeIn}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.note, { backgroundColor: colors.dangerBg }]}>
          <Icon name="alert" size={18} color={colors.danger} />
          <Text style={[typeScale.label, styles.noteText, { color: colors.danger }]}>
            <Text style={{ fontFamily: fonts.overline }}>Sorry, you need to be 18 or older.</Text> Study Buddy is only for
            adults, so you can’t create an account yet.
          </Text>
        </Animated.View>
      ) : null}
      {result.status === 'invalid' ? (
        <Animated.View entering={FadeIn} style={[styles.note, { backgroundColor: colors.dangerBg }]}>
          <Icon name="alert" size={18} color={colors.danger} />
          <Text style={[typeScale.label, styles.noteText, { color: colors.danger }]}>That date doesn’t look right.</Text>
        </Animated.View>
      ) : null}
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  flexYear: { flex: 1.5 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 14, paddingHorizontal: 16, borderRadius: radius.input },
  noteText: { flex: 1, fontFamily: fonts.body, lineHeight: 21 },
});
