import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Highlight } from '@/components/AppText';
import { Button, PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { EmailAuthError, resetPassword, signInWithEmail, signUpWithEmail } from '@/lib/auth';
import { fonts, gutter, minTouch, type as typeScale, useTheme } from '@/theme';

type Mode = 'signIn' | 'signUp';

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Sign in or create an account with email and password (next to Apple and Google). */
export default function EmailSignIn() {
  const { colors } = useTheme();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const valid = looksLikeEmail(email) && password.length >= (mode === 'signUp' ? 8 : 1);

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'signIn') {
        const { isNewUser } = await signInWithEmail(email, password);
        router.replace(isNewUser ? '/onboarding/name' : '/discover');
      } else {
        const result = await signUpWithEmail(email, password);
        if (result.needsConfirmation) {
          setMode('signIn');
          setNotice(`We sent a link to ${email.trim()}. Open it to confirm your email, then sign in here.`);
        } else {
          router.replace('/onboarding/name');
        }
      }
    } catch (e) {
      setError(e instanceof EmailAuthError ? e.message : 'We couldn’t sign you in. Check your connection and try again.');
      if (__DEV__) console.warn('[emailSignIn]', e);
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    if (!looksLikeEmail(email)) {
      setError('Type your email above first, then tap “Forgot password?”.');
      return;
    }
    setError(null);
    try {
      await resetPassword(email);
      setNotice(`If there’s an account for ${email.trim()}, we sent it a link to choose a new password.`);
    } catch (e) {
      setError(e instanceof EmailAuthError ? e.message : 'Couldn’t send the email. Try again in a moment.');
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
            <Icon name="back" size={22} color={colors.text} />
          </PressableScale>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
            {mode === 'signIn' ? (
              <>
                Sign in with <Highlight>email</Highlight>
              </>
            ) : (
              <>
                Create an <Highlight>account</Highlight>
              </>
            )}
          </Text>

          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'signUp' ? 'At least 8 characters' : 'Your password'}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={submit}
          />

          {error ? (
            <Text accessibilityRole="alert" style={[typeScale.label, { color: colors.danger, fontFamily: fonts.body }]}>
              {error}
            </Text>
          ) : null}
          {notice ? <Text style={[typeScale.label, { color: colors.textSecondary, fontFamily: fonts.body }]}>{notice}</Text> : null}

          <Button
            label={busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : 'Create account'}
            disabled={!valid || busy}
            onPress={submit}
          />

          {mode === 'signIn' ? (
            <PressableScale accessibilityRole="button" onPress={forgot} style={styles.link}>
              <Text style={[typeScale.label, { color: colors.link, fontFamily: fonts.overline }]}>Forgot password?</Text>
            </PressableScale>
          ) : null}

          <PressableScale
            accessibilityRole="button"
            onPress={() => {
              setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              setError(null);
              setNotice(null);
            }}
            style={styles.link}>
            <Text style={[typeScale.label, { color: colors.link, fontFamily: fonts.overline }]}>
              {mode === 'signIn' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </Text>
          </PressableScale>

          {mode === 'signUp' ? (
            <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
              You must be 18 or older. By creating an account you agree to our Terms and confirm you have read our Privacy Policy.
            </Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: gutter - 8, paddingTop: 4 },
  back: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 32, gap: 18 },
  link: { minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
});
