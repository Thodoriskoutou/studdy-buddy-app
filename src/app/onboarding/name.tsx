import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Highlight } from '@/components/AppText';
import { OnboardingStep } from '@/components/OnboardingStep';
import { TextField } from '@/components/TextField';
import { useOnboarding } from '@/features/onboarding/OnboardingContext';
import { cleanFirstName } from '@/features/onboarding/validate';
import { type as typeScale, useTheme } from '@/theme';

export default function NameStep() {
  const { colors } = useTheme();
  const { draft, update } = useOnboarding();
  const [name, setName] = useState(draft.firstName);
  const clean = cleanFirstName(name);

  function next() {
    update({ firstName: clean });
    router.push('/onboarding/birthday');
  }

  return (
    <OnboardingStep
      step={1}
      title={
        <>
          What’s your first <Highlight>name</Highlight>?
        </>
      }
      canContinue={clean.length > 0}
      onContinue={next}>
      <TextField
        big
        value={name}
        onChangeText={setName}
        accessibilityLabel="First name"
        placeholder="First name"
        autoComplete="given-name"
        textContentType="givenName"
        autoCapitalize="words"
        autoFocus
        maxLength={40}
        returnKeyType="next"
        onSubmitEditing={() => clean && next()}
      />
      <Text style={[typeScale.caption, { color: colors.textSecondary, marginTop: -14 }]}>
        This is how you’ll appear. First name only.
      </Text>
    </OnboardingStep>
  );
}
