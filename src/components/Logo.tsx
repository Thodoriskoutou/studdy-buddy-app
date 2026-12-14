import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { fonts, palette, useTheme } from '@/theme';

/**
 * Two students, one open book that doubles as a speech bubble.
 * The two people are Burnt Enamel and Fired Copper; keep them in that order.
 */
export function LogoMark({ size = 48, onDark }: { size?: number; onDark?: boolean }) {
  const { scheme } = useTheme();
  const dark = onDark ?? scheme === 'dark';
  const stroke = dark ? palette.porcelain : palette.petroleumInk;
  const page = dark ? palette.petroleumInk : palette.porcelain;
  const left = dark ? palette.firedCopper : palette.burntEnamel;
  const right = dark ? palette.copperLight : palette.firedCopper;
  return (
    <Svg width={size} height={(size * 60) / 64} viewBox="0 0 64 60" accessibilityLabel="Study Buddy">
      <Path d="M32 2v6M21 5l3.5 5M43 5l-3.5 5" fill="none" stroke={palette.firedCopper} strokeWidth={3} strokeLinecap="round" />
      <Circle cx={24} cy={20} r={7} fill={left} />
      <Circle cx={40} cy={20} r={7} fill={right} />
      <Path d="M12 41c0-8 5-13 12-13s12 5 12 13z" fill={left} />
      <Path d="M28 41c0-8 5-13 12-13s12 5 12 13z" fill={right} />
      <Path
        d="M5 37c9-3 18-2 27 3 9-5 18-6 27-3v12c-9-3-18-2-27 3-9-5-18-6-27-3z"
        fill={page}
        stroke={stroke}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
      <Path d="M32 40v12" stroke={stroke} strokeWidth={3} />
      <Path d="M27.5 52.5 32 59l4.5-6.5z" fill={stroke} />
    </Svg>
  );
}

/** `onDark` forces the dark-surface colours (e.g. the always-dark Match screen). */
export function Logo({ size = 48, onDark }: { size?: number; onDark?: boolean }) {
  const { colors } = useTheme();
  const fontSize = Math.round(size * 0.42);
  const study = onDark ? palette.porcelain : colors.text;
  const buddy = onDark ? palette.copperLight : colors.link;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Study Buddy">
      <LogoMark size={size} onDark={onDark} />
      <View>
        <Text style={[styles.word, { fontSize, lineHeight: fontSize * 0.98, color: study }]}>Study</Text>
        <Text style={[styles.word, { fontSize, lineHeight: fontSize * 0.98, color: buddy }]}>Buddy</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  word: { fontFamily: fonts.display, letterSpacing: -0.4 },
});
