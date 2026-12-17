import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Highlight } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Logo } from '@/components/Logo';
import { SwapTicket } from '@/components/SwapTicket';
import { SignInCancelled, signIn, signInDemo } from '@/lib/auth';
import { demoAvailable } from '@/lib/demo/mode';
import { HELP_URL, PRIVACY_URL, TERMS_URL, openLink } from '@/lib/links';
import { fonts, gutter, palette, minTouch, radius, type as typeScale, useTheme } from '@/theme';

export default function Welcome() {
  const { colors } = useTheme();
  const [busy, setBusy] = useState<'apple' | 'google' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSignIn(provider: 'apple' | 'google' | 'demo') {
    if (busy) return;
    setBusy(provider);
    setError(null);
    try {
      const { isNewUser } = provider === 'demo' ? await signInDemo() : await signIn(provider);
      if (isNewUser) router.push('/onboarding/name');
      else router.replace('/discover');
    } catch (e) {
      if (!(e instanceof SignInCancelled)) {
        const code = String((e as { code?: string }).code ?? '');
        setError(
          code.includes('permission-denied')
            ? 'This account is suspended after reports from other students. If you think this is a mistake, tap “Trouble signing in?”.'
            : 'We couldn’t sign you in. Check your connection and try again.',
        );
        if (__DEV__) console.warn('[signIn]', e);
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <SafeAreaView edges={['top']} style={styles.top}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <Logo size={48} />
        </Animated.View>
        <Animated.Text
          entering={FadeInDown.delay(120).duration(450)}
          accessibilityRole="header"
          style={[typeScale.hero, { color: colors.text }]}>
          You’re good at something. Someone <Highlight>needs it.</Highlight>
        </Animated.Text>
        <Animated.View entering={FadeInDown.delay(260).duration(450)} style={styles.example}>
          <View style={styles.tilt}>
            <SwapTicket learn="Mathematics" teach="Accounting" partner="Leo" />
          </View>
          <Text style={[typeScale.overline, { color: colors.textSecondary, fontFamily: fonts.label }]}>
            Maya · Economics, university
          </Text>
        </Animated.View>
        <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
          For students anywhere: university, college, vocational school or online.
        </Text>
      </SafeAreaView>

      <Animated.View entering={FadeInUp.delay(400).duration(450)} style={[styles.sheet, { backgroundColor: colors.sheet }]}>
        <SafeAreaView edges={['bottom']} style={styles.sheetInner}>
          <Button
            variant="light"
            label={busy === 'apple' ? 'Signing in…' : 'Continue with Apple'}
            icon={<AppleGlyph />}
            disabled={busy !== null && busy !== 'apple'}
            onPress={() => onSignIn('apple')}
          />
          <Button
            variant="outline"
            label={busy === 'google' ? 'Signing in…' : 'Continue with Google'}
            icon={<GoogleGlyph />}
            disabled={busy !== null && busy !== 'google'}
            onPress={() => onSignIn('google')}
          />
          <Text
            accessibilityRole="button"
            onPress={() => !busy && router.push('/email')}
            style={[typeScale.label, styles.textButton, { color: colors.onSheet }]}>
            Continue with email
          </Text>
          {demoAvailable ? (
            <Text
              accessibilityRole="button"
              accessibilityHint="Try the app with made-up people. Nothing is sent anywhere."
              onPress={() => onSignIn('demo')}
              style={[typeScale.label, styles.textButton, { color: palette.copperLight }]}>
              {busy === 'demo' ? 'Opening the demo…' : 'Try the demo account'}
            </Text>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={[typeScale.label, styles.error, { color: palette.copperLight }]}>
              {error}
            </Text>
          ) : null}
          <Text style={[typeScale.overline, styles.legal, { color: colors.onSheetSecondary }]}>
            You must be 18 or older. By continuing you agree to our{' '}
            <Text accessibilityRole="link" style={[styles.legalLink, { color: colors.onSheet }]} onPress={() => openLink(TERMS_URL)}>
              Terms
            </Text>{' '}
            and confirm you have read our{' '}
            <Text accessibilityRole="link" style={[styles.legalLink, { color: colors.onSheet }]} onPress={() => openLink(PRIVACY_URL)}>
              Privacy Policy
            </Text>
            .
          </Text>
          <Text
            accessibilityRole="link"
            onPress={() => openLink(HELP_URL)}
            style={[typeScale.label, styles.trouble, { color: palette.copperLight }]}>
            Trouble signing in?
          </Text>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

function AppleGlyph() {
  return (
    <Svg width={18} height={20} viewBox="0 0 17 20" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path
        fill="#111111"
        d="M14.1 10.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.7-1-2.7-3.9zM11.7 3.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"
      />
    </Svg>
  );
}

function GoogleGlyph() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.7 17.8 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
      <Path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6.1z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flex: 1, paddingHorizontal: gutter, paddingTop: 28, gap: 22 },
  example: { gap: 6 },
  tilt: { transform: [{ rotate: '-1.5deg' }] },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  sheetInner: { paddingHorizontal: gutter, paddingTop: 22, paddingBottom: 12, gap: 10 },
  legal: { fontFamily: fonts.body, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  error: { textAlign: 'center', fontFamily: fonts.body },
  legalLink: { textDecorationLine: 'underline' },
  textButton: { minHeight: minTouch, textAlign: 'center', textAlignVertical: 'center', paddingVertical: 12, fontFamily: fonts.overline },
  trouble: { minHeight: minTouch, textAlign: 'center', textAlignVertical: 'center', paddingVertical: 13, fontFamily: fonts.overline },
});
