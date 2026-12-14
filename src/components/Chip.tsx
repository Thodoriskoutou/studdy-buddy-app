import { StyleSheet, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { radius, type as typeScale, useTheme } from '@/theme';

type Props = {
  label: string;
  /** teach = green outline, learn = amber outline, selected = Ink fill. */
  kind?: 'default' | 'teach' | 'learn';
  selected?: boolean;
  removable?: boolean;
  onPress?: () => void;
};

/** Radius 10, never pills. */
export function Chip({ label, kind = 'default', selected, removable, onPress }: Props) {
  const { colors } = useTheme();
  const border = selected
    ? colors.text
    : kind === 'teach'
      ? colors.teachBorder
      : kind === 'learn'
        ? colors.learnBorder
        : colors.border;
  const bg = selected ? colors.text : colors.surface;
  const fg = selected ? colors.background : colors.text;

  return (
    <PressableScale
      accessibilityRole={removable ? 'button' : 'togglebutton'}
      accessibilityLabel={removable ? `Remove ${label}` : label}
      accessibilityState={removable ? undefined : { selected: !!selected }}
      onPress={onPress}
      haptic={!removable}
      hitSlop={4}
      style={[styles.chip, { backgroundColor: bg, borderColor: border, paddingRight: removable ? 10 : 14 }]}>
      <View style={styles.row}>
        <Text style={[typeScale.label, { color: fg }]}>{label}</Text>
        {removable ? <Icon name="close" size={14} color={colors.textSecondary} /> : null}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 38,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    paddingLeft: 14,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
