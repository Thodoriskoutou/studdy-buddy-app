import { createEventInCalendarAsync } from 'expo-calendar/legacy';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { callables } from '@/lib/backend';
import { fonts, palette, radius, type as typeScale, useTheme } from '@/theme';

import { formatWhen, type Session } from './chat';

type Props = {
  matchId: string;
  messageId: string;
  session: Session;
  mine: boolean;
  name: string;
  onOtherTime: () => void;
};

/** A study session ticket in the chat (design: "Study session" card). */
export function SessionCard({ matchId, messageId, session, mine, name, onOtherTime }: Props) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  // Stored from the proposer's side; flip it for the other person.
  const learn = mine ? session.learn : session.teach;
  const teach = mine ? session.teach : session.learn;

  async function answer(accept: boolean) {
    setBusy(true);
    try {
      await callables.answerSession()({ matchId, messageId, accept });
      if (!accept) onOtherTime();
    } finally {
      setBusy(false);
    }
  }

  function addToCalendar() {
    const end = new Date(session.at.getTime() + 90 * 60_000);
    createEventInCalendarAsync({
      title: `Study session with ${name}`,
      startDate: session.at,
      endDate: end,
      location: session.place,
      notes: [learn && `You learn ${learn}.`, teach && `You teach ${teach}.`].filter(Boolean).join(' ') || undefined,
    }).catch(() => {});
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.top}>
        <View style={styles.titleRow}>
          <View style={[styles.icon, { backgroundColor: palette.petroleumInk }]}>
            <Icon name="calendar" size={17} color={palette.copperLight} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>Study session</Text>
          <Text style={[typeScale.caption, styles.from, { color: colors.textSecondary }]}>{mine ? 'from you' : `from ${name}`}</Text>
        </View>
        <View style={styles.meta}>
          <View style={styles.metaItem}>
            <Icon name="clock" size={15} color={colors.textSecondary} />
            <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{formatWhen(session.at)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Icon name="pin" size={15} color={colors.textSecondary} />
            <Text style={[typeScale.caption, { color: colors.textSecondary }]} numberOfLines={1}>
              {session.place}
            </Text>
          </View>
        </View>
      </View>
      <View style={[styles.perf, { borderColor: colors.border }]}>
        <View style={[styles.notch, styles.notchL, { backgroundColor: colors.background }]} />
        <View style={[styles.notch, styles.notchR, { backgroundColor: colors.background }]} />
      </View>
      <View style={styles.bottom}>
        <View style={styles.swap}>
          {learn ? (
            <Text style={[styles.pill, { backgroundColor: colors.learnBg, color: colors.learn }]} numberOfLines={1}>
              You learn {learn}
            </Text>
          ) : null}
          {teach ? (
            <Text style={[styles.pill, { backgroundColor: colors.teachBg, color: colors.teach }]} numberOfLines={1}>
              You teach {teach}
            </Text>
          ) : null}
        </View>
        {session.status === 'proposed' ? (
          mine ? (
            <Text style={[typeScale.label, { color: colors.textSecondary }]}>Waiting for {name} to answer</Text>
          ) : (
            <View style={styles.buttons}>
              <PressableScale
                accessibilityRole="button"
                disabled={busy}
                onPress={() => answer(true)}
                style={[styles.btn, { backgroundColor: colors.primary }]}>
                <Text style={[typeScale.label, { color: colors.onPrimary, fontFamily: fonts.overline }]}>Accept</Text>
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                disabled={busy}
                onPress={() => answer(false)}
                style={[styles.btn, styles.outline, { borderColor: colors.border }]}>
                <Text style={[typeScale.label, { color: colors.text, fontFamily: fonts.overline }]}>Other time</Text>
              </PressableScale>
            </View>
          )
        ) : session.status === 'accepted' ? (
          <View style={[styles.accepted, { backgroundColor: colors.teachBg }]}>
            <Text style={[typeScale.label, { color: colors.teach, fontFamily: fonts.overline }]}>Accepted</Text>
            <PressableScale accessibilityRole="button" onPress={addToCalendar} hitSlop={8}>
              <Text style={[typeScale.label, { color: colors.text, fontFamily: fonts.display }]}>Add to calendar</Text>
            </PressableScale>
          </View>
        ) : (
          <Text style={[typeScale.label, { color: colors.textSecondary }]}>Not this time</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, marginVertical: 4 },
  top: { padding: 16, gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontSize: 16 },
  from: { marginLeft: 'auto' },
  meta: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '60%' },
  perf: { borderTopWidth: 2, borderStyle: 'dashed', height: 0 },
  notch: { position: 'absolute', top: -10, width: 18, height: 18, borderRadius: 9 },
  notchL: { left: -9 },
  notchR: { right: -9 },
  bottom: { padding: 16, paddingTop: 12, gap: 10 },
  swap: { flexDirection: 'row', gap: 8 },
  pill: { flex: 1, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.chip, fontFamily: fonts.label, fontSize: 13, overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 1.5 },
  accepted: { height: 44, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
