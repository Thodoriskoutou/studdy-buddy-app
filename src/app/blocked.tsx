import { deleteDoc, doc } from '@react-native-firebase/firestore';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { callables, currentUid, db } from '@/lib/firebase';
import { gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

type Person = { uid: string; firstName: string; at: number | null };

/** Settings › Blocked people. Unblocking lets you see each other in Discover again; old chats stay closed. */
export default function Blocked() {
  const { colors } = useTheme();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await callables.listBlocked()({});
      setPeople(data.people);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function unblock(p: Person) {
    const me = currentUid();
    if (!me) return;
    setPeople((list) => list?.filter((x) => x.uid !== p.uid) ?? null);
    try {
      await deleteDoc(doc(db(), 'users', me, 'blocks', p.uid));
    } catch {
      load();
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <Icon name="back" size={22} color={colors.text} />
        </PressableScale>
        <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
          Blocked people
        </Text>
      </View>
      <FlatList
        data={people ?? []}
        keyExtractor={(p) => p.uid}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <Text style={[typeScale.caption, styles.intro, { color: colors.textSecondary }]}>
            They can’t see you or contact you. If you unblock someone, you may see each other in Discover again. Past chats stay
            closed.
          </Text>
        }
        ListEmptyComponent={
          people === null && !error ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
              {error ? 'Couldn’t load the list. Check your connection.' : 'You haven’t blocked anyone.'}
            </Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.row, { backgroundColor: colors.surface }]}>
            <View style={[styles.avatar, { backgroundColor: colors.fill }]}>
              <Text style={[typeScale.heading, { color: colors.textSecondary }]}>{item.firstName.slice(0, 1)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={[typeScale.heading, { color: colors.text }]}>{item.firstName}</Text>
              {item.at ? (
                <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
                  Blocked {new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(item.at)}
                </Text>
              ) : null}
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Unblock ${item.firstName}`}
              onPress={() => unblock(item)}
              style={[styles.unblock, { borderColor: colors.border }]}
            >
              <Text style={[typeScale.label, { color: colors.text }]}>Unblock</Text>
            </PressableScale>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: gutter - 8, paddingBottom: 8 },
  back: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: gutter, paddingBottom: 48, gap: 10 },
  intro: { marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.input },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  unblock: { minHeight: minTouch, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, justifyContent: 'center' },
});
