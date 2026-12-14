import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { signOut } from '@/lib/auth';
import { callables } from '@/lib/firebase';
import { minTouch, radius, type as typeScale, useTheme } from '@/theme';

/**
 * Download my data. The design emails a link; with no mail service yet the
 * file is built straight away and the link opens here (valid for 7 days).
 */
export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const [state, setState] = useState<'idle' | 'working' | { url: string; expiresAt: number } | 'error' | 'limit'>('idle');

  // Start fresh each time the sheet opens.
  const [lastOpen, setLastOpen] = useState(visible);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) setState('idle');
  }

  async function run() {
    setState('working');
    try {
      const { data } = await callables.requestExport()({});
      setState({ url: data.url, expiresAt: data.expiresAt });
    } catch (e) {
      setState((e as { code?: string }).code?.includes('resource-exhausted') ? 'limit' : 'error');
    }
  }

  const ready = typeof state === 'object';
  return (
    <Sheet visible={visible} onClose={onClose} tone="light" title={ready ? 'Your data is ready' : 'Download your data'}>
      <View style={styles.body}>
        <View style={[styles.iconWrap, { backgroundColor: colors.teachBg }]}>
          <Icon name={ready ? 'check' : 'download'} size={26} color={colors.teach} />
        </View>
        {ready ? (
          <>
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
              One zip file with your profile, photos, matches, the messages you sent and your settings. The link works for 7 days,
              until {new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long' }).format(state.expiresAt)}.
            </Text>
            <Button label="Download" onPress={() => Linking.openURL(state.url)} icon={<Icon name="download" size={18} color={colors.onPrimary} />} />
            <Secondary label="Done" onPress={onClose} />
          </>
        ) : (
          <>
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
              We’ll gather everything you’ve shared with Study Buddy: profile, photos, matches, messages and settings, in one zip
              file. It takes a few seconds.
            </Text>
            {state === 'error' ? (
              <Text style={[typeScale.caption, { color: colors.danger }]}>Something went wrong. Try again in a minute.</Text>
            ) : null}
            {state === 'limit' ? (
              <Text style={[typeScale.caption, { color: colors.danger }]}>You can download your data twice a day. Try again tomorrow.</Text>
            ) : null}
            <Button label={state === 'working' ? 'Gathering your data…' : 'Get my data'} disabled={state === 'working'} onPress={run} />
            <Secondary label="Cancel" onPress={onClose} />
          </>
        )}
      </View>
    </Sheet>
  );
}

/** Delete account (design: "Settings · delete account"). */
export function DeleteSheet({
  visible,
  onClose,
  onExportFirst,
}: {
  visible: boolean;
  onClose: () => void;
  onExportFirst: () => void;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await callables.deleteAccount()({ confirm: true });
      await signOut().catch(() => {});
      router.replace('/welcome');
    } catch {
      setError('We couldn’t delete your account just now. Nothing was removed; try again in a minute.');
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={busy ? () => {} : onClose} tone="light" title="Delete your account?">
      <View style={styles.body}>
        <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
          This permanently deletes your profile, photos, matches and the messages you sent. It can’t be undone. Everything is gone
          from our systems within 30 days.
        </Text>
        <View style={[styles.note, { backgroundColor: colors.learnBg }]}>
          <Icon name="alert" size={18} color={colors.learn} />
          <View style={styles.flex}>
            <Text style={[typeScale.label, { color: colors.text }]}>Have Pro?</Text>
            <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
              Deleting your account doesn’t cancel it. Cancel it first in your App Store or Google Play subscriptions.
            </Text>
          </View>
        </View>
        {error ? <Text style={[typeScale.caption, { color: colors.danger }]}>{error}</Text> : null}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Delete my account"
          disabled={busy}
          onPress={remove}
          style={[styles.danger, { backgroundColor: colors.danger }]}
        >
          <Text style={[typeScale.button, { color: '#FFFFFF' }]}>{busy ? 'Deleting…' : 'Delete my account'}</Text>
        </PressableScale>
        <Secondary label="Download my data first" disabled={busy} onPress={onExportFirst} />
        <Secondary label="Keep my account" disabled={busy} onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** Bordered secondary action on a light sheet. */
function Secondary({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.secondary, { borderColor: colors.border, opacity: disabled ? 0.5 : 1 }]}
    >
      <Text style={[typeScale.button, { color: colors.text }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  secondary: { minHeight: minTouch + 12, borderRadius: radius.button, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  body: { gap: 14, paddingTop: 4 },
  flex: { flex: 1, gap: 2 },
  iconWrap: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.input },
  danger: { minHeight: minTouch + 12, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
