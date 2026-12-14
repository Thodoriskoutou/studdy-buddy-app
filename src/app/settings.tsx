import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { useIsPro } from '@/features/pro/useIsPro';
import { DeleteSheet, ExportSheet } from '@/features/settings/AccountSheets';
import { Group, Row } from '@/features/settings/Row';
import { setPushSetting, useIsAdmin, useUserSettings } from '@/features/settings/useSettings';
import { lastProvider, signOut, type Provider } from '@/lib/auth';
import { config } from '@/lib/config';
import { callables } from '@/lib/firebase';
import { hapticsEnabled, setHapticsEnabled } from '@/lib/haptics';
import { enablePush } from '@/lib/push';
import { gutter, minTouch, radius, type as typeScale, useTheme, type Appearance } from '@/theme';

const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

/** Settings (design: "Settings"). */
export default function Settings() {
  const { colors, appearance, setAppearance } = useTheme();
  const settings = useUserSettings();
  const { pro } = useIsPro();
  const admin = useIsAdmin();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [haptics, setHaptics] = useState(hapticsEnabled());
  const [blockedCount, setBlockedCount] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'export' | 'delete' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);

  useEffect(() => {
    lastProvider().then(setProvider);
  }, []);

  useFocusEffect(
    useCallback(() => {
      callables
        .listBlocked()({})
        .then(({ data }) => setBlockedCount(data.people.length))
        .catch(() => {});
    }, []),
  );

  async function togglePush(on: boolean) {
    setNote(null);
    if (on) {
      const granted = await enablePush();
      if (!granted) setNote('Notifications are off for Study Buddy in your phone’s settings.');
    }
    await setPushSetting(on).catch(() => setNote('Couldn’t save that. Check your connection.'));
  }

  async function togglePause(paused: boolean) {
    setPausing(true);
    try {
      await callables.setPaused()({ paused });
    } catch {
      setNote('Couldn’t change that. Check your connection.');
    } finally {
      setPausing(false);
    }
  }

  async function logOut() {
    await signOut();
    router.replace('/welcome');
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <Icon name="back" size={22} color={colors.text} />
        </PressableScale>
        <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
          Settings
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.group}>
          <Text style={[typeScale.overline, styles.groupTitle, { color: colors.textSecondary }]}>APPEARANCE</Text>
          <View accessibilityRole="radiogroup" style={[styles.segment, { backgroundColor: colors.surface }]}>
            {APPEARANCES.map((a) => {
              const on = appearance === a.id;
              return (
                <PressableScale
                  key={a.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setAppearance(a.id)}
                  style={[styles.segmentItem, on && { backgroundColor: colors.primary }]}
                >
                  <Text style={[typeScale.label, { color: on ? colors.onPrimary : colors.text }]}>{a.label}</Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <Group title="Account">
          <Row
            icon="user"
            title={provider ? `Signed in with ${provider === 'apple' ? 'Apple' : 'Google'}` : 'Signed in'}
            detail="Your sign-in is handled by Apple or Google. We never see your password."
          />
          <Row
            icon="bell"
            title="Notifications"
            detail="Requests, matches and messages. Never message text on the lock screen."
            toggle={{ value: settings?.push ?? true, onChange: togglePush, disabled: !settings }}
          />
          <Row
            icon="vibrate"
            title="Haptics"
            detail="Vibrate on swipes, matches and invites"
            toggle={{
              value: haptics,
              onChange: (v) => {
                setHaptics(v);
                setHapticsEnabled(v);
              },
            }}
            last
          />
        </Group>

        <Group title="Privacy & safety">
          <Row
            icon="pause"
            title="Pause my profile"
            detail="Hide me from Discover. Chats stay open."
            toggle={{ value: settings?.paused ?? false, onChange: togglePause, disabled: !settings || pausing }}
          />
          <Row
            icon="block"
            title="Blocked people"
            value={blockedCount === null ? undefined : String(blockedCount)}
            onPress={() => router.push('/blocked')}
          />
          <Row
            icon="download"
            title="Download my data"
            detail="A copy of everything you have shared"
            onPress={() => setSheet('export')}
            last={!admin}
          />
          {admin ? <Row icon="flag" title="Review reports" detail="Admin only" onPress={() => router.push('/admin')} last /> : null}
        </Group>

        <Group title="Study Buddy Pro">
          <Row
            icon="star"
            title={pro ? 'You have Pro' : 'Get Pro'}
            value={pro ? 'Manage' : 'From €1.99'}
            onPress={() => router.push('/pro')}
            last
          />
        </Group>

        <Group title="About">
          <Row
            icon="doc"
            title="Privacy policy"
            onPress={config.privacyUrl ? () => WebBrowser.openBrowserAsync(config.privacyUrl) : undefined}
            value={config.privacyUrl ? undefined : 'Coming soon'}
          />
          <Row
            icon="doc"
            title="Terms of use"
            onPress={config.termsUrl ? () => WebBrowser.openBrowserAsync(config.termsUrl) : undefined}
            value={config.termsUrl ? undefined : 'Coming soon'}
          />
          <Row
            icon="help"
            title="Help and contact"
            detail="Questions about your data go here too"
            onPress={config.helpEmail ? () => Linking.openURL(`mailto:${config.helpEmail}`) : undefined}
            last
          />
        </Group>

        {note ? <Text style={[typeScale.caption, { color: colors.danger }]}>{note}</Text> : null}

        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Row icon="logout" title="Log out" onPress={logOut} />
          <Row icon="trash" title="Delete account" tone="danger" onPress={() => setSheet('delete')} last />
        </View>
      </ScrollView>

      <ExportSheet visible={sheet === 'export'} onClose={() => setSheet(null)} />
      <DeleteSheet visible={sheet === 'delete'} onClose={() => setSheet(null)} onExportFirst={() => setSheet('export')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: gutter - 8, paddingBottom: 8 },
  back: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: gutter, paddingBottom: 48, gap: 22 },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4 },
  segment: { flexDirection: 'row', borderRadius: radius.input, padding: 4, gap: 4 },
  segmentItem: { flex: 1, minHeight: minTouch, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.card, paddingHorizontal: 14 },
});
