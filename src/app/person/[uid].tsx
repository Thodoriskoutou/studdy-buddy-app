import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { cardStore, schoolLine } from '@/features/discover/cardStore';
import { SafetySheets } from '@/features/discover/SafetySheets';
import { PushPrompt } from '@/features/social/PushPrompt';
import { QUOTA_TEXT, studyTogether } from '@/features/social/studyTogether';
import { callables } from '@/lib/firebase';
import { fonts, gutter, minTouch, palette, radius, type as typeScale, useTheme } from '@/theme';

/** Full profile of someone from Discover (design: "Leo's profile"). */
export default function Person() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { uid, mode } = useLocalSearchParams<{ uid: string; mode?: 'request' }>();
  const card = uid ? cardStore.get(uid) : undefined;
  const [page, setPage] = useState(0);
  const [safety, setSafety] = useState<'block' | 'report' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pushAsk, setPushAsk] = useState(0);
  const fromRequest = mode === 'request';

  async function onStudyTogether() {
    if (!card || busy) return;
    setBusy(true);
    setNote(null);
    if (fromRequest) {
      try {
        const { data } = await callables.respondToRequest()({ from: card.uid, accept: true });
        cardStore.remove(card.uid);
        if (data.matchId) router.replace({ pathname: '/match/[id]', params: { id: data.matchId } });
      } catch {
        setNote('Couldn’t accept right now. Try again.');
      } finally {
        setBusy(false);
      }
      return;
    }
    const res = await studyTogether(card.uid);
    setBusy(false);
    if (res.kind === 'matched') {
      cardStore.remove(card.uid);
      router.replace({ pathname: '/match/[id]', params: { id: res.matchId } });
    } else if (res.kind === 'sent') {
      cardStore.remove(card.uid);
      setNote(`Request sent. We’ll let you know if ${card.firstName} wants to study too.`);
      setPushAsk((n) => n + 1);
    } else {
      setNote(res.kind === 'quota' ? QUOTA_TEXT : 'Couldn’t send that request. Try again.');
    }
  }

  async function onDecline() {
    if (!card || busy) return;
    setBusy(true);
    try {
      await callables.respondToRequest()({ from: card.uid, accept: false });
      cardStore.remove(card.uid);
      router.back();
    } catch {
      setNote('Couldn’t do that right now. Try again.');
      setBusy(false);
    }
  }
  const sent = note?.startsWith('Request sent') ?? false;

  if (!card) {
    return (
      <SafeAreaView style={[styles.missing, { backgroundColor: colors.background }]}>
        <Text style={[typeScale.heading, { color: colors.text }]}>This profile isn’t available</Text>
        <Button label="Back to Discover" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const photoHeight = Math.round(width * 1.1);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
        <View style={{ height: photoHeight }}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {card.photos.map((p, i) => (
              <Image
                key={p.id}
                source={{ uri: p.url }}
                style={{ width, height: photoHeight, backgroundColor: colors.fill }}
                contentFit="cover"
                accessibilityLabel={`${card.firstName}, photo ${i + 1} of ${card.photos.length}`}
              />
            ))}
          </ScrollView>
          {card.photos.length > 1 ? (
            <View style={[styles.dots, { top: insets.top + 8 }]}>
              {card.photos.map((p, i) => (
                <View key={p.id} style={[styles.dot, { backgroundColor: i === page ? palette.porcelain : 'rgba(245,245,239,0.45)' }]} />
              ))}
            </View>
          ) : null}
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            style={[styles.back, { top: insets.top + 20 }]}>
            <Icon name="back" size={22} color={palette.porcelain} />
          </PressableScale>
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={[typeScale.display, { color: colors.text }]}>
                {card.firstName}, {card.age}
              </Text>
              <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>{schoolLine(card)}</Text>
              <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{card.school}</Text>
            </View>
            <View style={[styles.fit, { backgroundColor: palette.petroleumInk }]}>
              <Text style={[typeScale.label, { color: palette.firedCopper, fontFamily: fonts.display }]}>{card.fit.score}%</Text>
              <Text style={[typeScale.overline, { color: palette.porcelain }]}>swap fit</Text>
            </View>
          </View>

          {card.distance || card.online ? (
            <View style={styles.row}>
              {card.distance ? <Chip label={card.distance} /> : null}
              {card.online ? <Chip label="Studies online" /> : null}
            </View>
          ) : null}

          {card.bio ? (
            <Text style={[typeScale.body, { color: colors.text, fontStyle: 'italic' }]}>“{card.bio}”</Text>
          ) : null}

          {card.fit.theyTeachMe.length > 0 ? (
            <Section title={`${card.firstName} teaches you`} icon="learn" tone="learn" items={card.fit.theyTeachMe} />
          ) : null}
          {card.fit.iTeachThem.length > 0 ? (
            <Section title={`You teach ${card.firstName}`} icon="teach" tone="teach" items={card.fit.iTeachThem} />
          ) : null}

          <View style={styles.group}>
            <Text style={[typeScale.heading, { color: colors.text }]}>Also good at</Text>
            <View style={styles.row}>
              {card.strong
                .filter((s) => !card.fit.theyTeachMe.includes(s))
                .map((s) => (
                  <Chip key={s} label={s} />
                ))}
            </View>
          </View>

          {card.tags.length > 0 ? (
            <View style={styles.group}>
              <Text style={[typeScale.heading, { color: colors.text }]}>Tags</Text>
              <View style={styles.row}>
                {card.tags.map((t) => (
                  <Chip key={t} label={t} selected={card.fit.sharedTags.includes(t)} />
                ))}
              </View>
            </View>
          ) : null}

          <View style={[styles.safety, { borderColor: colors.borderSubtle }]}>
            <PressableScale accessibilityRole="button" onPress={() => setSafety('block')} style={styles.safetyButton}>
              <Icon name="block" size={18} color={colors.textSecondary} />
              <Text style={[typeScale.label, { color: colors.textSecondary }]}>Block</Text>
            </PressableScale>
            <PressableScale accessibilityRole="button" onPress={() => setSafety('report')} style={styles.safetyButton}>
              <Icon name="flag" size={18} color={colors.danger} />
              <Text style={[typeScale.label, { color: colors.danger }]}>Report</Text>
            </PressableScale>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.cta, { paddingBottom: insets.bottom + 12, backgroundColor: colors.background }]}>
        {note ? (
          <Text accessibilityLiveRegion="polite" style={[typeScale.caption, styles.note, { color: colors.textSecondary }]}>
            {note}
          </Text>
        ) : null}
        <View style={styles.ctaRow}>
          {fromRequest ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Not now"
              onPress={onDecline}
              disabled={busy}
              style={[styles.decline, { borderColor: colors.border }]}>
              <Text style={[typeScale.button, { color: colors.text }]}>Not now</Text>
            </PressableScale>
          ) : null}
          <Button
            label={busy ? 'One moment…' : sent ? 'Request sent' : 'Study together'}
            variant="brand"
            disabled={busy || sent}
            style={styles.ctaMain}
            onPress={onStudyTogether}
          />
        </View>
      </View>

      <PushPrompt trigger={pushAsk} name={card.firstName} />
      <SafetySheets
        person={safety ? card : null}
        start={safety ?? 'menu'}
        onClose={() => setSafety(null)}
        onRemoved={() => {
          cardStore.remove(card.uid);
          router.back();
        }}
      />
    </View>
  );
}

function Section({ title, icon, tone, items }: { title: string; icon: 'learn' | 'teach'; tone: 'learn' | 'teach'; items: string[] }) {
  const { colors } = useTheme();
  const fg = tone === 'learn' ? colors.learn : colors.teach;
  return (
    <View style={[styles.section, { backgroundColor: tone === 'learn' ? colors.learnBg : colors.teachBg }]}>
      <View style={styles.sectionTitle}>
        <Icon name={icon} size={16} strokeWidth={2.6} color={fg} />
        <Text style={[typeScale.overline, { color: fg }]}>{title.toUpperCase()}</Text>
      </View>
      <View style={styles.row}>
        {items.map((s) => (
          <Chip key={s} label={s} kind={tone} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: gutter },
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 28, height: 4, borderRadius: 2 },
  back: {
    position: 'absolute',
    left: 14,
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    backgroundColor: 'rgba(33,45,45,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: gutter, gap: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  fit: { borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  group: { gap: 10 },
  section: { borderRadius: 20, padding: 16, gap: 10 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  safety: { flexDirection: 'row', gap: 12, borderTopWidth: 1, paddingTop: 16 },
  safetyButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: minTouch, paddingHorizontal: 8 },
  note: { textAlign: 'center', marginBottom: 8 },
  ctaRow: { flexDirection: 'row', gap: 10 },
  ctaMain: { flex: 1 },
  decline: { minHeight: 56, paddingHorizontal: 18, borderRadius: radius.button, borderWidth: 1.5, justifyContent: 'center' },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter, paddingTop: 12 },
});
