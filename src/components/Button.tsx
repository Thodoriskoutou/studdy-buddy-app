import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { minTouch, motion, radius, type as typeScale, useTheme } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean };

/** Everywhere: buttons scale to 97% while pressed (motion plan). */
export function PressableScale({ style, onPressIn, onPressOut, onPress, haptic, disabled, ...rest }: PressableScaleProps) {
  const scale = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPressIn={(e) => {
        if (!reduceMotion) scale.set(withSpring(motion.pressScale, motion.spring.press));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, motion.spring.press));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.(e);
      }}
      style={[style, animated]}
    />
  );
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  /** primary = Ink "Continue"; brand = "Study together" only; outline = secondary on dark sheets. */
  variant?: 'primary' | 'brand' | 'light' | 'outline';
  disabled?: boolean;
  icon?: ReactNode;
  trailingArrow?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'primary', disabled, icon, trailingArrow, accessibilityHint, style }: ButtonProps) {
  const { colors } = useTheme();
  const look = disabled
    ? { bg: colors.disabled, fg: colors.onDisabled, border: 'transparent' }
    : {
        primary: { bg: colors.primary, fg: colors.onPrimary, border: 'transparent' },
        brand: { bg: colors.brand, fg: colors.onBrand, border: 'transparent' },
        light: { bg: colors.onSheet, fg: '#111111', border: 'transparent' },
        outline: { bg: 'transparent', fg: colors.onSheet, border: colors.sheetBorder },
      }[variant];

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { backgroundColor: look.bg, borderColor: look.border }, style]}>
      <View style={styles.inner}>
        {icon}
        <Text style={[typeScale.button, { color: look.fg }]}>{label}</Text>
        {trailingArrow ? <Icon name="forward" size={18} color={look.fg} /> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    minWidth: minTouch,
    borderRadius: radius.button,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
