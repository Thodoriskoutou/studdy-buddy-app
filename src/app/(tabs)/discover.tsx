import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { TAB_BAR_SPACE } from '@/components/FloatingTabBar';
import { Icon } from '@/components/Icon';
import { LogoMark } from '@/components/Logo';
import { activeFilterCount } from '@/features/discover/filters';
import { FiltersSheet } from '@/features/discover/FiltersSheet';
import { SafetySheets } from '@/features/discover/SafetySheets';
import { SwipeDeck } from '@/features/discover/SwipeDeck';
import { useDiscover } from '@/features/discover/useDiscover';
import { useIsPro } from '@/features/pro/useIsPro';
import { useMyProfile } from '@/features/profile/useMyProfile';
import { PushPrompt } from '@/features/social/PushPrompt';
import { QUOTA_TEXT, studyTogether as sendStudyRequest } from '@/features/social/studyTogether';
import type { DiscoverCard } from '@/lib/firebase';
import { fonts, gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

export default function Discover() {
  const { colors } = useTheme();
  const { photoIssue } = useLocalSearchParams<{ photoIssue?: string }>();
  const { profile } = useMyProfile();
  const d = useDiscover();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<DiscoverCard | null>(null);
  const [fling, setFling] = useState<{ dir: 'left' | 'right'; key: number } | null>(null);
  const { pro } = useIsPro();
  const [proHint, setProHint] = useState(false);
  const [notice, setNotice] = useState<string | null>(
    photoIssue ? 'Some of your photos didn’t go through. You can add them again from your profile.' : null,
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => {
      setNotice(null);
      setProHint(false);
    }, 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const top = d.cards[0];
  const learnOptions = profile?.weak ?? [];
  const filterCount = activeFilterCount(d.filters);

  const [pushAsk, setPushAsk] = useState<{ n: number; name?: string }>({ n: 0 });

  async function studyTogether(card: DiscoverCard) {
    d.removeCard(card.uid);
    const res = await sendStudyRequest(card.uid);
    if (res.kind === 'matched') {
      router.push({ pathname: '/match/[id]', params: { id: res.matchId } });
    } else if (res.kind === 'sent') {
      setNotice(`Request sent. We’ll let you know if ${card.firstName} wants to study too.`);
      setPushAsk((p) => ({ n: p.n + 1, name: card.firstName }));
    } else if (res.kind === 'quota') {
      setNotice(QUOTA_TEXT);
      setProHint(true);
    } else {
      setNotice('Couldn’t send that request. Check your connection and try again.');
    }
  }

  async function undo() {
    if (!pro) {
      router.push('/pro');
      return;
    }
    const r = await d.undo();
    if (r === 'none') setNotice('Nobody to bring back. Skips from the last 30 days can be undone one by one.');
    if (r === 'error') setNotice('Couldn’t undo that. Check your connection.');
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[typeScale.display, { color: colors.text }]}>
            Discover
          </Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
            onPress={() => setFiltersOpen(true)}
            style={[styles.filtersButton, { backgroundColor: colors.surface }]}>
            <Icon name="filters" size={20} color={colors.text} />
            {filterCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                <Text style={[styles.badgeText, { color: colors.onPrimary }]}>{filterCount}</Text>
              </View>
            ) : null}
          </PressableScale>
        </View>

        {learnOptions.length > 0 ? (
          <View style={styles.learn}>
            <Text style={[typeScale.overline, { color: colors.textSecondary }]}>LEARN</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.learnChips}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Subject to learn" style={styles.learnChips}>
                <Chip label="All" selected={!d.filters.learn} onPress={() => d.setFilters({ ...d.filters, learn: null })} />
                {learnOptions.map((s) => {
                  const on = d.filters.learn === s.trim().toLowerCase();
                  return (
                    <Chip
                      key={s}
                      label={s}
                      kind="learn"
                      selected={on}
                      onPress={() => d.setFilters({ ...d.filters, learn: on ? null : s.trim().toLowerCase() })}
                    />
                  );
                })}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {notice ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: colors.sheet }]}>
            <Icon name="info" size={18} color={colors.accent} />
            <Text style={[typeScale.caption, { color: colors.onSheet, flex: 1 }]}>{notice}</Text>
            {proHint && !pro ? (
              <PressableScale accessibilityRole="button" onPress={() => router.push('/pro')} style={styles.noticeAction}>
                <Text style={[typeScale.label, { color: colors.accent }]}>Get Pro</Text>
              </PressableScale>
            ) : null}
          </Animated.View>
        ) : null}

        {d.location === 'undetermined' ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Icon name="pin" size={22} color={colors.text} />
            <Text style={[typeScale.heading, { color: colors.text }]}>See who studies near you</Text>
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
              We use a rough location (about 1 km) to show distances like “2 km away”. Nobody ever sees where you are.
            </Text>
            <Button label="Use my rough location" onPress={d.askLocation} />
          </View>
        ) : null}

        {d.status === 'loading' ? (
          <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
            <ActivityIndicator color={colors.text} />
            <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>Finding study partners…</Text>
          </View>
        ) : d.status === 'error' ? (
          <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
            <Text style={[typeScale.heading, { color: colors.text }]}>Couldn’t load Discover</Text>
            <Text style={[typeScale.bodySmall, styles.center, { color: colors.textSecondary }]}>
              Check your connection and try again.
            </Text>
            <Button label="Try again" onPress={d.reload} />
          </View>
        ) : top ? (
          <>
            <SwipeDeck
              cards={d.cards}
              fling={fling}
              onSkip={(c) => d.skip(c.uid)}
              onStudyTogether={studyTogether}
              onOpen={(c) => router.push({ pathname: '/person/[uid]', params: { uid: c.uid } })}
              onMenu={setMenuFor}
            />
            <View style={styles.actions}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={pro ? 'Undo last skip' : 'Undo last skip, part of Pro'}
                onPress={undo}
                style={[styles.undo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Icon name="undo" size={20} color={colors.text} />
              </PressableScale>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`Skip ${top.firstName}`}
                onPress={() => setFling({ dir: 'left', key: Date.now() })}
                style={[styles.skip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Icon name="close" size={24} color={colors.text} />
              </PressableScale>
              <Button
                label="Study together"
                variant="brand"
                style={styles.together}
                onPress={() => setFling({ dir: 'right', key: Date.now() })}
              />
            </View>
          </>
        ) : (
          <View style={[styles.placeholder, { backgroundColor: colors.surface }]}>
            <LogoMark size={56} />
            <Text style={[typeScale.heading, { color: colors.text }]}>No one new right now</Text>
            <Text style={[typeScale.bodySmall, styles.center, { color: colors.textSecondary }]}>
              Try a bigger distance or include online study partners. New people join every day.
            </Text>
            <Button label="Change filters" onPress={() => setFiltersOpen(true)} />
          </View>
        )}
      </ScrollView>

      <FiltersSheet
        visible={filtersOpen}
        initial={d.filters}
        hasLocation={d.location === 'shared' || d.location === 'granted'}
        pro={pro}
        onGetPro={() => {
          setFiltersOpen(false);
          router.push('/pro');
        }}
        onClose={() => setFiltersOpen(false)}
        onShareLocation={d.askLocation}
        onApply={(f) => {
          setFiltersOpen(false);
          d.setFilters(f);
        }}
      />
      <PushPrompt trigger={pushAsk.n} name={pushAsk.name} />
      <SafetySheets
        person={menuFor}
        onClose={() => setMenuFor(null)}
        onRemoved={d.removeCard}
        onViewProfile={() => {
          const uid = menuFor?.uid;
          setMenuFor(null);
          if (uid) router.push({ pathname: '/person/[uid]', params: { uid } });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: TAB_BAR_SPACE + 8, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filtersButton: { width: minTouch, height: minTouch, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.overline, fontSize: 11 },
  learn: { gap: 8 },
  learnChips: { flexDirection: 'row', gap: 8 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.input },
  card: { borderRadius: radius.card, padding: 20, gap: 10 },
  placeholder: { borderRadius: radius.card, padding: 28, alignItems: 'center', gap: 12, minHeight: 320, justifyContent: 'center' },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  undo: { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  noticeAction: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: 6 },
  skip: { width: 56, height: 56, borderRadius: radius.button, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  together: { flex: 1 },
});
