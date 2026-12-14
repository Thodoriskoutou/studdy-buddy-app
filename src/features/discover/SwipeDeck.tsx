import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { DiscoverCard } from '@/lib/firebase';
import { fonts, palette, radius } from '@/theme';

import { DiscoverCardView } from './DiscoverCardView';

type Props = {
  cards: DiscoverCard[];
  onSkip: (card: DiscoverCard) => void;
  onStudyTogether: (card: DiscoverCard) => void;
  onOpen: (card: DiscoverCard) => void;
  onMenu: (card: DiscoverCard) => void;
  /** Bumped by the Skip / Study together buttons to fling the top card. */
  fling: { dir: 'left' | 'right'; key: number } | null;
};

const TILT_DEG = 12;
const THRESHOLD = 0.35; // of screen width
const FLING_VELOCITY = 900;
const SPRING_BACK = { damping: 16, stiffness: 220, mass: 0.8 };

/**
 * Motion plan, "Discover swipe": the card follows the finger with up to 12°
 * tilt, commits past 35% of the width or on a quick flick, and springs back
 * otherwise. A haptic tick marks the commit point. Reduced motion: no tilt,
 * cards fade instead of flying.
 */
export function SwipeDeck({ cards, onSkip, onStudyTogether, onOpen, onMenu, fling }: Props) {
  const top = cards[0];
  const next = cards[1];
  if (!top) return null;
  return (
    <View style={styles.deck}>
      {next ? (
        <View style={[StyleSheet.absoluteFill, styles.behind]} pointerEvents="none">
          <DiscoverCardView card={next} onOpen={() => {}} onMenu={() => {}} />
        </View>
      ) : null}
      <TopCard
        key={top.uid}
        card={top}
        fling={fling}
        onSkip={onSkip}
        onStudyTogether={onStudyTogether}
        onOpen={onOpen}
        onMenu={onMenu}
      />
    </View>
  );
}

function TopCard({
  card,
  fling,
  onSkip,
  onStudyTogether,
  onOpen,
  onMenu,
}: Omit<Props, 'cards'> & { card: DiscoverCard }) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fade = useSharedValue(1);
  const passed = useSharedValue(0); // -1 / 0 / 1: which side of the threshold we are on
  const threshold = width * THRESHOLD;

  const commit = (dir: 'left' | 'right') => {
    if (dir === 'right') onStudyTogether(card);
    else onSkip(card);
  };
  const tick = () => Haptics.selectionAsync().catch(() => {});

  function flyOut(dir: 'left' | 'right') {
    'worklet';
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(commit, dir);
    };
    if (reduceMotion) {
      fade.set(withTiming(0, { duration: 180 }, done));
      return;
    }
    x.set(withTiming((dir === 'right' ? 1 : -1) * width * 1.4, { duration: 260 }, done));
  }

  // Skip / Study together buttons animate the same way as a swipe.
  useEffect(() => {
    if (fling) flyOut(fling.dir);
    // Only react to a new button press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fling?.key]);

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-18, 18],
    onUpdate: (e) => {
      'worklet';
      x.set(e.translationX);
      y.set(e.translationY * 0.25);
      const side = e.translationX > threshold ? 1 : e.translationX < -threshold ? -1 : 0;
      if (side !== passed.get()) {
        passed.set(side);
        if (side !== 0) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      const go =
        Math.abs(e.translationX) > threshold || (Math.abs(e.velocityX) > FLING_VELOCITY && Math.abs(e.translationX) > 40);
      passed.set(0);
      if (go) {
        flyOut(e.translationX > 0 ? 'right' : 'left');
      } else {
        x.set(withSpring(0, SPRING_BACK));
        y.set(withSpring(0, SPRING_BACK));
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      {
        rotate: reduceMotion
          ? '0deg'
          : `${interpolate(x.get(), [-width, 0, width], [-TILT_DEG, 0, TILT_DEG], Extrapolation.CLAMP)}deg`,
      },
    ],
  }));
  const yesStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [20, threshold], [0, 1], Extrapolation.CLAMP),
  }));
  const noStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-threshold, -20], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={cardStyle}>
        <DiscoverCardView card={card} onOpen={() => onOpen(card)} onMenu={() => onMenu(card)} />
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampYes, yesStyle]}>
          <Text style={[styles.stampText, { color: palette.porcelain }]}>Study together</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.stamp, styles.stampNo, noStyle]}>
          <Text style={[styles.stampText, { color: palette.petroleumInk }]}>Skip</Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  deck: { position: 'relative' },
  behind: { transform: [{ scale: 0.95 }, { translateY: 14 }], opacity: 0.7 },
  stamp: { position: 'absolute', top: 70, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.chip },
  stampYes: { left: 16, backgroundColor: palette.burntEnamel, transform: [{ rotate: '-8deg' }] },
  stampNo: { right: 16, backgroundColor: palette.porcelain, transform: [{ rotate: '8deg' }] },
  stampText: { fontFamily: fonts.display, fontSize: 18 },
});
