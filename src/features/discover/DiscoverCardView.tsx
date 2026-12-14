import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { SwapTicket } from '@/components/SwapTicket';
import type { DiscoverCard } from '@/lib/firebase';
import { fonts, palette, radius, type as typeScale, useTheme } from '@/theme';

import { extraNote, schoolLine } from './cardStore';

type Props = {
  card: DiscoverCard;
  onOpen: () => void;
  onMenu: () => void;
};

export const PHOTO_HEIGHT = 236;

/** One Discover card: photo with swap fit, who they are, and the swap ticket. */
export function DiscoverCardView({ card, onOpen, onMenu }: Props) {
  const { colors } = useTheme();
  const learn = card.fit.theyTeachMe;
  const teach = card.fit.iTeachThem;
  const photo = card.photos[0]?.url;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${card.firstName}, ${card.age}. ${card.fit.score}% swap fit. Open profile`}
        onPress={onOpen}
        haptic={false}>
        <View style={[styles.photo, { backgroundColor: colors.fill }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
          ) : null}
          <View style={styles.photoTop}>
            <View style={[styles.fit, { backgroundColor: palette.petroleumInk }]}>
              <Text style={[typeScale.label, { color: palette.firedCopper, fontFamily: fonts.display }]}>
                {card.fit.score}% swap fit
              </Text>
            </View>
            {card.wantsYou ? (
              <View style={[styles.fit, { backgroundColor: palette.burntEnamel }]}>
                <Text style={[typeScale.label, { color: palette.porcelain, fontFamily: fonts.display }]}>Wants to study with you</Text>
              </View>
            ) : null}
          </View>
          {card.distance || card.online ? (
            <View style={styles.photoBottom}>
              {card.distance ? (
                <View style={[styles.pill, { backgroundColor: 'rgba(245,245,239,0.92)' }]}>
                  <Icon name="pin" size={14} color={palette.petroleumInk} />
                  <Text style={[typeScale.overline, { color: palette.petroleumInk }]}>{card.distance}</Text>
                </View>
              ) : null}
              {card.online ? (
                <View style={[styles.pill, { backgroundColor: 'rgba(245,245,239,0.92)' }]}>
                  <Icon name="online" size={14} color={palette.petroleumInk} />
                  <Text style={[typeScale.overline, { color: palette.petroleumInk }]}>Online</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </PressableScale>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`More options for ${card.firstName}`}
        onPress={onMenu}
        hitSlop={6}
        style={[styles.menu, { backgroundColor: 'rgba(33,45,45,0.72)' }]}>
        <Icon name="more" size={22} strokeWidth={3.2} color={palette.porcelain} />
      </PressableScale>

      <View style={styles.body}>
        <View>
          <Text style={[typeScale.title, { color: colors.text }]} numberOfLines={1}>
            {card.firstName}, {card.age}
          </Text>
          <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]} numberOfLines={1}>
            {schoolLine(card)}
          </Text>
        </View>

        {learn.length > 0 && teach.length > 0 ? (
          <SwapTicket
            learn={learn[0]}
            teach={teach[0]}
            partner={card.firstName}
            learnNote={extraNote(learn)}
            teachNote={extraNote(teach)}
            groundColor={colors.surface}
          />
        ) : (
          <OneWay card={card} />
        )}

        {card.fit.sharedTags.length > 0 ? (
          <View style={styles.tags}>
            <Text style={[typeScale.overline, { color: colors.textSecondary }]}>Both</Text>
            {card.fit.sharedTags.slice(0, 3).map((t) => (
              <Chip key={t} label={t} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** When only one side helps, say so plainly instead of drawing half a ticket. */
function OneWay({ card }: { card: DiscoverCard }) {
  const { colors } = useTheme();
  const theyTeach = card.fit.theyTeachMe.length > 0;
  const list = theyTeach ? card.fit.theyTeachMe : card.fit.iTeachThem;
  return (
    <View style={[styles.oneWay, { backgroundColor: theyTeach ? colors.learnBg : colors.teachBg }]}>
      <Icon name={theyTeach ? 'learn' : 'teach'} size={16} color={theyTeach ? colors.learn : colors.teach} />
      <Text style={[typeScale.label, { color: colors.text, flex: 1 }]} numberOfLines={2}>
        {theyTeach ? `${card.firstName} can teach you ${list.join(', ')}` : `You can teach ${card.firstName} ${list.join(', ')}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, overflow: 'hidden' },
  photo: { height: PHOTO_HEIGHT, justifyContent: 'space-between' },
  photoTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 14, paddingRight: 64 },
  photoBottom: { flexDirection: 'row', gap: 8, padding: 14 },
  fit: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.chip },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.chip },
  menu: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 18, gap: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  oneWay: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 20 },
});
