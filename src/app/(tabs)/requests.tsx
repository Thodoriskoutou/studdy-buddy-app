import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { TAB_BAR_SPACE } from '@/components/FloatingTabBar';
import { Icon } from '@/components/Icon';
import { LogoMark } from '@/components/Logo';
import { Sheet } from '@/components/Sheet';
import { cardStore } from '@/features/discover/cardStore';
import { useRequestCount } from '@/features/social/hooks';
import { callables, type DiscoverCard, type LockedRequest, type RequestList } from '@/lib/firebase';
import { fonts, gutter, palette, radius, type as typeScale, useTheme } from '@/theme';

const SHORT_TYPE: Record<string, string> = {
  university: 'Uni',
  college: 'College',
  vocational: 'Vocational',
  online: 'Online',
  bootcamp: 'Bootcamp',
  other: 'Other',
};

/** Requests (design: "Study requests"). One free reveal a day; the rest stay locked. */
export default function Requests() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const liveCount = useRequestCount();
  const [list, setList] = useState<RequestList | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [confirm, setConfirm] = useState<LockedRequest | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await callables.listRequests()({});
      cardStore.set(data.revealed);
      setList(data);
      setStatus('ready');
    } catch {
      setStatus((s) => (s === 'ready' ? s : 'error'));
    }
  }, []);

  // Reload whenever the tab opens, and when the live count changes while it is open.
  useFocusEffect(
    useCallback(() => {
      if (liveCount >= 0) load();
    }, [load, liveCount]),
  );

  function open(card: DiscoverCard) {
    cardStore.set([card]);
    router.push({ pathname: '/person/[uid]', params: { uid: card.uid, mode: 'request' } });
  }

  async function reveal(req: LockedRequest) {
    setRevealing(true);
    try {
      const { data } = await callables.revealRequest()({ id: req.id });
      setConfirm(null);
      await load();
      open(data.card);
    } catch (e) {
      setConfirm(null);
      const reason = (e as { details?: { reason?: string } }).details?.reason;
      setNote(reason === 'reveal-used' ? 'You’ve used today’s free reveal. You get another one tomorrow.' : 'Couldn’t reveal that one. Try again.');
    } finally {
      setRevealing(false);
    }
  }

  const total = list?.total ?? liveCount;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: palette.petroleumInk, paddingTop: insets.top + 16 }]}>
        <Text accessibilityRole="header" style={[typeScale.title, { color: palette.porcelain, fontFamily: fonts.display }]}>
          Requests
        </Text>
        <Text style={[typeScale.bodySmall, { color: '#CDD3CB' }]}>
          {total > 0 ? (
            <>
              <Text style={{ color: palette.copperLight, fontFamily: fonts.overline }}>
                {total} {total === 1 ? 'student' : 'students'}
              </Text>{' '}
              {total === 1 ? 'wants' : 'want'} to study with you
            </>
          ) : (
            'People who want to study with you show up here'
          )}
        </Text>
      </View>

      <ScrollView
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
        }>
        {status === 'loading' ? (
          <ActivityIndicator color={colors.text} style={styles.spinner} />
        ) : status === 'error' && !list ? (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Text style={[typeScale.heading, { color: colors.text }]}>Couldn’t load your requests</Text>
            <Button label="Try again" onPress={load} />
          </View>
        ) : list && list.total === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <LogoMark size={56} />
            <Text style={[typeScale.heading, { color: colors.text }]}>No requests yet</Text>
            <Text style={[typeScale.bodySmall, styles.center, { color: colors.textSecondary }]}>
              Tap “Study together” on people in Discover. When someone asks you back, you’ll see them here.
            </Text>
            <Button label="Go to Discover" onPress={() => router.navigate('/discover')} />
          </View>
        ) : list ? (
          <>
            {!list.pro ? (
              <View style={[styles.banner, { backgroundColor: colors.teachBg }]}>
                <Icon name="info" size={18} color={colors.teach} />
                <Text style={[typeScale.caption, { color: colors.teach, flex: 1 }]}>
                  <Text style={{ fontFamily: fonts.overline }}>1 free reveal a day.</Text> The rest show up in Discover as you go,
                  marked “Wants to study with you”.
                </Text>
              </View>
            ) : null}
            {note ? (
              <Text accessibilityLiveRegion="polite" style={[typeScale.caption, { color: colors.textSecondary }]}>
                {note}
              </Text>
            ) : null}
            <View style={styles.grid}>
              {list.revealed.map((c) => (
                <RevealedTile key={c.uid} card={c} onPress={() => open(c)} />
              ))}
              {list.locked.map((r) => (
                <LockedTile
                  key={r.id}
                  req={r}
                  onPress={() => {
                    setNote(null);
                    if (list.freeRevealAvailable) setConfirm(r);
                    else setNote('You’ve used today’s free reveal. Look out for “Wants to study with you” in Discover.');
                  }}
                />
              ))}
            </View>
            {!list.pro && list.locked.length > 0 ? (
              <View style={[styles.proCard, { backgroundColor: palette.petroleumInk }]}>
                <Text style={[typeScale.overline, { color: palette.firedCopper }]}>STUDY BUDDY PRO</Text>
                <Text style={[typeScale.heading, { color: palette.porcelain }]}>
                  See all {list.total} people who want to study with you
                </Text>
                <Button label="See all with Pro" variant="brand" onPress={() => router.push('/pro')} />
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <Sheet
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        title="Use today’s free reveal?"
        footer={
          <View style={styles.buttons}>
            <Button label={revealing ? 'Revealing…' : 'Reveal'} variant="light" disabled={revealing} onPress={() => confirm && reveal(confirm)} />
            <Button label="Not now" variant="outline" onPress={() => setConfirm(null)} />
          </View>
        }>
        <Text style={[typeScale.bodySmall, { color: colors.onSheetSecondary }]}>
          You’ll see who this is and can say yes or no. You get one free reveal each day.
        </Text>
      </Sheet>
    </View>
  );
}

function SwapLines({ learn, teach }: { learn: string[]; teach: string[] }) {
  const { colors } = useTheme();
  return (
    <>
      {learn[0] ? (
        <View style={styles.line}>
          <Icon name="learn" size={13} strokeWidth={2.6} color={colors.learn} />
          <Text numberOfLines={1} style={[styles.lineText, { color: colors.learn }]}>
            You learn {learn[0]}
          </Text>
        </View>
      ) : null}
      {teach[0] ? (
        <View style={styles.line}>
          <Icon name="teach" size={13} strokeWidth={2.6} color={colors.teach} />
          <Text numberOfLines={1} style={[styles.lineText, { color: colors.teach }]}>
            You teach {teach[0]}
          </Text>
        </View>
      ) : null}
    </>
  );
}

function RevealedTile({ card, onPress }: { card: DiscoverCard; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${card.firstName}, ${card.age}. Open request`}
      onPress={onPress}
      style={[styles.tile, { backgroundColor: colors.surface }]}>
      <View style={[styles.tilePhoto, { backgroundColor: colors.teachBg }]}>
        {card.photos[0] ? <Image source={{ uri: card.photos[0].url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={styles.tileBody}>
        <View style={styles.tileTop}>
          <Text numberOfLines={1} style={[styles.tileName, { color: colors.text }]}>
            {card.firstName}, {card.age}
          </Text>
          <Text style={[typeScale.overline, { color: colors.textSecondary }]}>{SHORT_TYPE[card.schoolType] ?? ''}</Text>
        </View>
        <SwapLines learn={card.fit.theyTeachMe} teach={card.fit.iTeachThem} />
      </View>
    </PressableScale>
  );
}

function LockedTile({ req, onPress }: { req: LockedRequest; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Hidden request. You learn ${req.learn[0] ?? ''}. Reveal`}
      onPress={onPress}
      style={[styles.tile, { backgroundColor: colors.surface }]}>
      <View style={[styles.tilePhoto, styles.locked, { backgroundColor: colors.learnBg }]}>
        <View style={[styles.lock, { backgroundColor: palette.petroleumInk }]}>
          <Icon name="lock" size={18} color={palette.copperLight} />
        </View>
      </View>
      <View style={styles.tileBody}>
        <View style={styles.tileTop}>
          <View accessibilityLabel="Hidden name" style={[styles.hiddenName, { backgroundColor: colors.border }]} />
          <Text style={[typeScale.overline, { color: colors.textSecondary }]}>{SHORT_TYPE[req.schoolType] ?? ''}</Text>
        </View>
        <SwapLines learn={req.learn} teach={req.teach} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { borderBottomLeftRadius: radius.sheet, borderBottomRightRadius: radius.sheet, paddingHorizontal: gutter, paddingBottom: 22, gap: 6 },
  content: { padding: gutter, paddingTop: 16, paddingBottom: TAB_BAR_SPACE + 16, gap: 12 },
  spinner: { marginTop: 40 },
  empty: { borderRadius: radius.card, padding: 28, alignItems: 'center', gap: 12 },
  center: { textAlign: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.input },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48.5%', borderRadius: 20, padding: 8, gap: 8 },
  tilePhoto: { height: 128, borderRadius: 14, overflow: 'hidden' },
  locked: { alignItems: 'center', justifyContent: 'center' },
  proCard: { borderRadius: radius.card, padding: 20, gap: 10 },
  lock: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileBody: { paddingHorizontal: 6, paddingBottom: 6, gap: 6 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  tileName: { fontFamily: fonts.display, fontSize: 15, flex: 1 },
  hiddenName: { width: 70, height: 14, borderRadius: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lineText: { fontFamily: fonts.overline, fontSize: 12, flex: 1 },
  buttons: { gap: 10 },
});
