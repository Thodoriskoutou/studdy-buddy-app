import { doc, getDoc } from '@react-native-firebase/firestore';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { useMyProfile } from '@/features/profile/useMyProfile';
import { usePhotoUrls } from '@/features/profile/usePhotoUrls';
import { usePartner } from '@/features/social/hooks';
import { currentUid, db } from '@/lib/firebase';
import { fonts, gutter, minTouch, palette, radius, type as typeScale } from '@/theme';

/** "You and Leo complete each other" (design: "Study match"). Always dark. */
export default function Match() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = currentUid();
  const [info, setInfo] = useState<{ other: string; learns: string[]; teaches: string[] } | null>(null);
  const partner = usePartner(info?.other);
  const { profile } = useMyProfile();
  const myUrls = usePhotoUrls(profile?.photos.slice(0, 1));
  const myPhoto = profile?.photos[0] ? myUrls[profile.photos[0]] : undefined;

  useEffect(() => {
    if (!id || !me) return;
    getDoc(doc(db(), 'matches', id))
      .then((s) => {
        const d = s.data();
        if (!d) return;
        setInfo({
          other: (d.members as string[]).find((m) => m !== me) ?? '',
          learns: d.swap?.[me]?.learns ?? [],
          teaches: d.swap?.[me]?.teaches ?? [],
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      })
      .catch(() => {});
  }, [id, me]);

  const name = partner?.firstName ?? '…';

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Logo size={34} onDark />
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Icon name="close" size={20} color={palette.porcelain} />
        </PressableScale>
      </View>

      <View style={styles.photos}>
        <Animated.View entering={ZoomIn.springify().damping(13)} style={[styles.circle, styles.left, { borderColor: palette.burntEnamel }]}>
          {myPhoto ? <Image source={{ uri: myPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </Animated.View>
        <Animated.View
          entering={ZoomIn.delay(120).springify().damping(13)}
          style={[styles.circle, styles.right, { borderColor: palette.firedCopper }]}>
          {partner?.photo ? <Image source={{ uri: partner.photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        </Animated.View>
        <Animated.View entering={ZoomIn.delay(260).springify()} style={styles.swap}>
          <Icon name="swap" size={22} color={palette.petroleumInk} />
        </Animated.View>
      </View>

      <Animated.View entering={FadeInUp.delay(200)} style={styles.titleBlock}>
        <Text accessibilityRole="header" style={styles.title}>
          You and {name} <Text style={{ color: palette.copperLight }}>complete each other</Text>
        </Text>
        <Text style={[typeScale.bodySmall, styles.sub]}>You both want to study together.</Text>
      </Animated.View>

      {info && (info.learns[0] || info.teaches[0]) ? (
        <Animated.View entering={FadeInUp.delay(300)} style={styles.ticket}>
          <View style={[styles.half, { alignItems: 'flex-start' }]}>
            <Text style={styles.ticketTag}>↓ You learn</Text>
            <Text style={styles.ticketSubject} numberOfLines={1}>
              {info.learns[0] ?? '—'}
            </Text>
            <Text style={styles.ticketFrom}>from {name}</Text>
          </View>
          <View style={styles.perf} />
          <View style={[styles.half, { alignItems: 'flex-end' }]}>
            <Text style={styles.ticketTag}>↑ You teach</Text>
            <Text style={styles.ticketSubject} numberOfLines={1}>
              {info.teaches[0] ?? '—'}
            </Text>
            <Text style={styles.ticketFrom}>to {name}</Text>
          </View>
        </Animated.View>
      ) : null}

      <View style={styles.actions}>
        <Button
          label="Propose a study session"
          trailingArrow
          style={{ backgroundColor: palette.firedCopper }}
          onPress={() => id && router.replace({ pathname: '/chat/[id]', params: { id, propose: '1' } })}
        />
        <Button label="Send a message" variant="outline" onPress={() => id && router.replace({ pathname: '/chat/[id]', params: { id } })} />
        <PressableScale accessibilityRole="button" onPress={() => router.back()} style={styles.keep}>
          <Text style={[typeScale.label, { color: palette.copperLight, fontFamily: fonts.overline }]}>Keep discovering</Text>
        </PressableScale>
      </View>
    </SafeAreaView>
  );
}

const C = 140;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.petroleumInk, paddingHorizontal: gutter, gap: 22 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  close: { width: minTouch, height: minTouch, borderRadius: 14, backgroundColor: '#364646', alignItems: 'center', justifyContent: 'center' },
  photos: { height: 160, alignItems: 'center' },
  circle: { position: 'absolute', top: 0, width: C, height: C, borderRadius: C / 2, borderWidth: 6, overflow: 'hidden', backgroundColor: palette.inkRaised },
  left: { left: '50%', marginLeft: -C + 10 },
  right: { left: '50%', marginLeft: -10 },
  swap: {
    position: 'absolute',
    top: 116,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.firedCopper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: { gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: palette.porcelain, textAlign: 'center' },
  sub: { color: '#CDD3CB', textAlign: 'center' },
  ticket: { flexDirection: 'row', borderRadius: 20, overflow: 'hidden', backgroundColor: palette.inkRaised },
  half: { flex: 1, padding: 16, gap: 4 },
  perf: { width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: palette.petroleumInk },
  ticketTag: { fontFamily: fonts.overline, fontSize: 12, color: palette.copperLight },
  ticketSubject: { fontFamily: fonts.display, fontSize: 17, color: palette.porcelain },
  ticketFrom: { fontFamily: fonts.body, fontSize: 13, color: '#CDD3CB' },
  actions: { marginTop: 'auto', gap: 10, paddingBottom: 12 },
  keep: { minHeight: minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.button },
});
