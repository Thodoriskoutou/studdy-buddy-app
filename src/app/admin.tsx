import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { callables, type ReportItem } from '@/lib/backend';
import { gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

/**
 * Report review queue (security plan, "Moderation queue"). Only people listed
 * in admins/{uid} get data; everyone else gets "Not available" from the server.
 * Three upheld reports suspend the account.
 */
export default function Admin() {
  const { colors } = useTheme();
  const [reports, setReports] = useState<ReportItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await callables.listReports()({});
      setReports(data.reports);
      setError(null);
    } catch {
      setError('Not available.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function resolve(r: ReportItem, uphold: boolean) {
    setBusy(r.id);
    try {
      const { data } = await callables.resolveReport()({ id: r.id, uphold });
      setReports((list) => list?.filter((x) => x.id !== r.id) ?? null);
      if (data.suspended) setError(`${r.reported.firstName} has ${data.upheld} upheld reports and is now suspended.`);
    } catch {
      setError('Couldn’t save that. It may already be handled.');
      load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <Icon name="back" size={22} color={colors.text} />
        </PressableScale>
        <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
          Review reports
        </Text>
      </View>
      <FlatList
        data={reports ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <DeleteOnRequest />
            {error ? <Text style={[typeScale.caption, { color: colors.danger }]}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          reports === null && !error ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>No open reports.</Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={styles.row}>
              <Text style={[typeScale.heading, styles.flex, { color: colors.text }]}>{item.reported.firstName}</Text>
              <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
                {item.reported.upheld} upheld before
              </Text>
            </View>
            <Text style={[typeScale.label, { color: colors.danger }]}>{item.reason}</Text>
            {item.details ? <Text style={[typeScale.bodySmall, { color: colors.text }]}>{item.details}</Text> : null}
            {item.reported.bio ? (
              <Text style={[typeScale.caption, { color: colors.textSecondary }]}>Bio: {item.reported.bio}</Text>
            ) : null}
            {item.messages.length > 0 ? (
              <View style={[styles.chat, { backgroundColor: colors.background }]}>
                {[...item.messages].reverse().map((m, i) => (
                  <Text key={i} style={[typeScale.caption, { color: m.from === 'reported' ? colors.text : colors.textSecondary }]}>
                    <Text style={{ fontWeight: '700' }}>{m.from === 'reported' ? item.reported.firstName : 'Reporter'}: </Text>
                    {m.kind === 'session' ? '(proposed a study session)' : m.text}
                  </Text>
                ))}
              </View>
            ) : (
              <Text style={[typeScale.caption, { color: colors.textSecondary }]}>No chat between them.</Text>
            )}
            <View style={styles.row}>
              <PressableScale
                accessibilityRole="button"
                disabled={busy === item.id}
                onPress={() => resolve(item, false)}
                style={[styles.action, { borderColor: colors.border }]}
              >
                <Text style={[typeScale.label, { color: colors.text }]}>Dismiss</Text>
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                disabled={busy === item.id}
                onPress={() => resolve(item, true)}
                style={[styles.action, { backgroundColor: colors.danger, borderColor: colors.danger }]}
              >
                <Text style={[typeScale.label, { color: '#FFFFFF' }]}>Uphold</Text>
              </PressableScale>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

/**
 * Deletion requested by email (the /delete-account page). Find the uid in
 * Supabase dashboard › Authentication › Users after confirming who is asking.
 */
function DeleteOnRequest() {
  const { colors } = useTheme();
  const [uid, setUid] = useState('');
  const [armed, setArmed] = useState(false);
  const [state, setState] = useState<string | null>(null);

  async function run() {
    setState('Deleting…');
    try {
      await callables.adminDeleteAccount()({ uid: uid.trim() });
      setState('Deleted. Reply to the person to confirm.');
      setUid('');
    } catch {
      setState('Couldn’t delete. Check the uid and try again.');
    } finally {
      setArmed(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Text style={[typeScale.heading, { color: colors.text }]}>Delete an account on request</Text>
      <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
        For deletion requests by email. Confirm who is asking first; this can’t be undone.
      </Text>
      <TextField
        placeholder="User id"
        value={uid}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={(t) => {
          setUid(t);
          setArmed(false);
        }}
      />
      <PressableScale
        accessibilityRole="button"
        disabled={uid.trim().length < 6}
        onPress={() => (armed ? run() : setArmed(true))}
        style={[styles.action, { backgroundColor: colors.danger, borderColor: colors.danger, opacity: uid.trim().length < 6 ? 0.5 : 1 }]}
      >
        <Text style={[typeScale.label, { color: '#FFFFFF' }]}>{armed ? 'Tap again to delete for good' : 'Delete this account'}</Text>
      </PressableScale>
      {state ? <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{state}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: 12, marginBottom: 4 },
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: gutter - 8, paddingBottom: 8 },
  back: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: gutter, paddingBottom: 48, gap: 12 },
  card: { borderRadius: radius.card, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chat: { borderRadius: 12, padding: 10, gap: 4 },
  action: { flex: 1, minHeight: minTouch, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
