import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { TAB_BAR_SPACE } from '@/components/FloatingTabBar';
import { LogoMark } from '@/components/Logo';
import { formatTime } from '@/features/social/chat';
import { type MatchRow, useMatches, usePartner } from '@/features/social/hooks';
import { currentUid } from '@/lib/firebase';
import { fonts, gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

/** Chats: everyone I matched with, newest conversation first. */
export default function Chats() {
  const { colors } = useTheme();
  const { rows, loading } = useMatches();

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <Text accessibilityRole="header" style={[typeScale.title, styles.title, { color: colors.text }]}>
            Chats
          </Text>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <View style={[styles.empty, { backgroundColor: colors.surface }]}>
              <LogoMark size={56} />
              <Text style={[typeScale.heading, { color: colors.text }]}>No study partners yet</Text>
              <Text style={[typeScale.bodySmall, styles.center, { color: colors.textSecondary }]}>
                When someone says yes to studying together, your conversation starts here.
              </Text>
              <Button label="Discover people" onPress={() => router.navigate('/discover')} />
            </View>
          )
        }
        ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.borderSubtle }]} />}
        renderItem={({ item }) => <ChatRow row={item} />}
      />
    </SafeAreaView>
  );
}

function preview(row: MatchRow, me: string | null): string {
  const m = row.lastMessage;
  if (!m) return `Say hi. You can help with ${row.teaches[0] ?? 'your subjects'}.`;
  const mine = m.sender === me;
  if (m.kind === 'session') return mine ? 'You proposed a study session' : 'Proposed a study session';
  return mine ? `You: ${m.text}` : m.text;
}

function ChatRow({ row }: { row: MatchRow }) {
  const { colors } = useTheme();
  const partner = usePartner(row.other);
  const name = partner?.firstName ?? 'Study partner';
  const text = preview(row, currentUid());

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Chat with ${name}${row.unread ? ', unread' : ''}. ${text}`}
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: row.id } })}
      style={styles.row}
    >
      <View style={[styles.avatar, { backgroundColor: colors.fill }]}>
        {partner?.photo ? (
          <Image source={partner.photo} style={styles.avatarImg} contentFit="cover" transition={150} />
        ) : (
          <Text style={[typeScale.heading, { color: colors.textSecondary }]}>{name.slice(0, 1)}</Text>
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.line}>
          <Text numberOfLines={1} style={[typeScale.heading, styles.name, { color: colors.text }]}>
            {name}
          </Text>
          {row.lastActivityAt ? (
            <Text style={[typeScale.caption, { color: row.unread ? colors.brand : colors.textSecondary }]}>
              {formatTime(row.lastActivityAt)}
            </Text>
          ) : null}
        </View>
        <View style={styles.line}>
          <Text
            numberOfLines={1}
            style={[
              typeScale.bodySmall,
              styles.preview,
              { color: row.unread ? colors.text : colors.textSecondary, fontFamily: row.unread ? fonts.label : fonts.body },
            ]}
          >
            {text}
          </Text>
          {row.unread ? <View style={[styles.dot, { backgroundColor: colors.brand }]} /> : null}
        </View>
        {row.learns[0] || row.teaches[0] ? (
          <View style={styles.chips}>
            {row.learns[0] ? (
              <View style={[styles.chip, { backgroundColor: colors.learnBg }]}>
                <Text style={[typeScale.overline, { color: colors.learn }]}>Learn {row.learns[0]}</Text>
              </View>
            ) : null}
            {row.teaches[0] ? (
              <View style={[styles.chip, { backgroundColor: colors.teachBg }]}>
                <Text style={[typeScale.overline, { color: colors.teach }]}>Teach {row.teaches[0]}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingTop: 16, paddingBottom: TAB_BAR_SPACE, flexGrow: 1 },
  title: { marginBottom: 16 },
  loading: { marginTop: 48 },
  empty: { borderRadius: radius.card, padding: 24, alignItems: 'center', gap: 12 },
  center: { textAlign: 'center' },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 72 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: minTouch },
  avatar: { width: 58, height: 58, borderRadius: 29, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: 58, height: 58 },
  body: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1 },
  preview: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 4 },
  chip: { borderRadius: radius.chip, paddingHorizontal: 8, paddingVertical: 3 },
});
