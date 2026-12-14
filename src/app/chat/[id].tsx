import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SafetySheets } from '@/features/discover/SafetySheets';
import { FLAG_TEXT, markRead, useMatchInfo, useMessages, type Message } from '@/features/social/chat';
import { usePartner } from '@/features/social/hooks';
import { PushPrompt } from '@/features/social/PushPrompt';
import { SessionCard } from '@/features/social/SessionCard';
import { SessionSheet } from '@/features/social/SessionSheet';
import { callables, currentUid } from '@/lib/firebase';
import { fonts, gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

type Pending = { key: string; text: string; failed: boolean };

/** One chat (design: "Chat with Leo"). */
/** Local id for a message that is still sending. */
let seq = 0;
const nextKey = () => `local-${++seq}`;

export default function Chat() {
  const { colors } = useTheme();
  const { id, propose } = useLocalSearchParams<{ id: string; propose?: string }>();
  const me = currentUid();
  const info = useMatchInfo(id);
  const match = info && info !== 'missing' ? info : null;
  const partner = usePartner(match?.other);
  const messages = useMessages(id);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [sessionOpen, setSessionOpen] = useState(propose === '1');
  const [menu, setMenu] = useState(false);
  const [pushAsk, setPushAsk] = useState(0);

  const name = partner?.firstName ?? '';
  const closed = info === 'missing' || (match !== null && match.status !== 'active');
  const latest = messages[0]?.id;

  // Opening the chat, and every new message while it's open, marks it read.
  useEffect(() => {
    if (id && match?.status === 'active') markRead(id);
  }, [id, latest, match?.status]);

  async function send(body: string, retryKey?: string) {
    const key = retryKey ?? nextKey();
    if (!id || !body.trim()) return;
    setPending((p) => [{ key, text: body, failed: false }, ...p.filter((x) => x.key !== key)]);
    try {
      await callables.sendMessage()({ matchId: id, text: body });
      setPending((p) => p.filter((x) => x.key !== key));
      if (messages.length === 0) setPushAsk((n) => n + 1);
    } catch {
      setPending((p) => p.map((x) => (x.key === key ? { ...x, failed: true } : x)));
    }
  }

  // Their first flagged message gets the safety note (security plan, "Chat safety").
  const firstFlag = [...messages].reverse().find((m) => m.kind === 'text' && m.sender !== me && m.flag);

  const items: ({ type: 'pending'; p: Pending } | { type: 'msg'; m: Message })[] = [
    ...pending.map((p) => ({ type: 'pending' as const, p })),
    ...messages.map((m) => ({ type: 'msg' as const, m })),
  ];

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.icon44}>
          <Icon name="back" size={22} color={colors.text} />
        </PressableScale>
        <View style={[styles.avatar, { backgroundColor: colors.learnBg }]}>
          {partner?.photo ? <Image source={{ uri: partner.photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {name}
          </Text>
          {match && (match.learns[0] || match.teaches[0]) ? (
            <Text style={[typeScale.overline, { color: colors.teach }]} numberOfLines={1}>
              {[match.learns[0], match.teaches[0]].filter(Boolean).join(' for ')}
            </Text>
          ) : null}
        </View>
        {!closed && partner ? (
          <PressableScale accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMenu(true)} style={styles.icon44}>
            <Icon name="more" size={22} strokeWidth={3} color={colors.text} />
          </PressableScale>
        ) : null}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          inverted
          data={items}
          keyExtractor={(it) => (it.type === 'pending' ? `p-${it.p.key}` : it.m.id)}
          contentContainerStyle={styles.list}
          ListFooterComponent={
            match?.learns[0] ? (
              <View style={[styles.icebreaker, { backgroundColor: colors.teachBg }]}>
                <Text style={[typeScale.overline, { color: colors.teach }]}>Icebreaker: what finally made {match.learns[0]} click?</Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            if (item.type === 'pending') {
              return (
                <View style={[styles.bubble, styles.mine, { backgroundColor: colors.primary, opacity: item.p.failed ? 1 : 0.6 }]}>
                  <Text style={[typeScale.bodySmall, { color: colors.onPrimary }]}>{item.p.text}</Text>
                  {item.p.failed ? (
                    <PressableScale accessibilityRole="button" onPress={() => send(item.p.text, item.p.key)}>
                      <Text style={[typeScale.overline, { color: colors.accent }]}>Not sent. Tap to retry</Text>
                    </PressableScale>
                  ) : null}
                </View>
              );
            }
            const m = item.m;
            const mine = m.sender === me;
            if (m.kind === 'session') {
              return (
                <SessionCard
                  matchId={id!}
                  messageId={m.id}
                  session={m.session}
                  mine={mine}
                  name={name}
                  onOtherTime={() => setSessionOpen(true)}
                />
              );
            }
            return (
              <View>
                <View
                  style={[
                    styles.bubble,
                    mine
                      ? [styles.mine, { backgroundColor: colors.primary }]
                      : [styles.theirs, { backgroundColor: colors.surface, borderColor: colors.border }],
                  ]}>
                  <Text selectable style={[typeScale.bodySmall, { color: mine ? colors.onPrimary : colors.text }]}>
                    {m.text}
                  </Text>
                </View>
                {firstFlag && firstFlag.id === m.id && m.kind === 'text' && m.flag ? (
                  <View accessibilityRole="alert" style={[styles.flag, { backgroundColor: colors.learnBg }]}>
                    <Icon name="shield" size={16} color={colors.learn} />
                    <Text style={[typeScale.caption, { color: colors.learn, flex: 1 }]}>
                      {name} {FLAG_TEXT[m.flag] ?? 'shared contact details'}. Take your time before moving off Study Buddy, and meet
                      somewhere public first.
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          }}
        />

        {closed ? (
          <View style={[styles.closed, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>This chat is closed.</Text>
            <Button label="Back to chats" onPress={() => router.navigate('/chats')} />
          </View>
        ) : (
          <View style={[styles.composer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Propose a study session"
              onPress={() => setSessionOpen(true)}
              style={[styles.icon44, styles.rounded, { backgroundColor: colors.teachBg }]}>
              <Icon name="calendar" size={20} color={colors.teach} />
            </PressableScale>
            <View style={[styles.inputWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <TextInput
                accessibilityLabel="Message"
                placeholder={name ? `Message ${name}` : 'Message'}
                placeholderTextColor={colors.textSecondary}
                value={text}
                onChangeText={setText}
                multiline
                maxLength={2000}
                style={[styles.input, { color: colors.text }]}
              />
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!text.trim()}
              onPress={() => {
                const body = text.trim();
                setText('');
                send(body);
              }}
              style={[styles.icon44, styles.rounded, { backgroundColor: text.trim() ? colors.brand : colors.disabled }]}>
              <Icon name="send" size={18} color={colors.onBrand} />
            </PressableScale>
          </View>
        )}
      </KeyboardAvoidingView>

      {id && match ? (
        <SessionSheet
          visible={sessionOpen && !closed}
          matchId={id}
          name={name || 'them'}
          learns={match.learns}
          teaches={match.teaches}
          onClose={() => setSessionOpen(false)}
        />
      ) : null}
      <PushPrompt trigger={pushAsk} name={name} />
      <SafetySheets person={menu && partner ? { uid: partner.uid, firstName: partner.firstName } : null} onClose={() => setMenu(false)} onRemoved={() => router.navigate('/chats')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1 },
  icon44: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  rounded: { borderRadius: 14 },
  avatar: { width: 42, height: 42, borderRadius: 14, overflow: 'hidden' },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.display, fontSize: 17 },
  list: { paddingHorizontal: 16, paddingVertical: 16, gap: 10 },
  icebreaker: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.chip, marginBottom: 6 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  mine: { alignSelf: 'flex-end', borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
  theirs: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 6,
  },
  flag: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 12, marginTop: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1 },
  inputWrap: { flex: 1, minHeight: minTouch, maxHeight: 120, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, justifyContent: 'center' },
  input: { fontFamily: fonts.body, fontSize: 15, paddingVertical: 10 },
  closed: { padding: gutter, gap: 12, borderTopWidth: 1, alignItems: 'center' },
});
