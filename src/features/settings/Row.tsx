import type { ReactNode } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { PressableScale } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { fonts, minTouch, radius, type as typeScale, useTheme } from '@/theme';

/** A titled group of rows on a card. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[typeScale.overline, styles.groupTitle, { color: colors.textSecondary }]}>
        {title.toUpperCase()}
      </Text>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>{children}</View>
    </View>
  );
}

type RowProps = {
  icon: IconName;
  title: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  tone?: 'default' | 'danger';
  /** A switch instead of a chevron. */
  toggle?: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean };
  last?: boolean;
};

export function Row({ icon, title, detail, value, onPress, tone = 'default', toggle, last }: RowProps) {
  const { colors } = useTheme();
  const fg = tone === 'danger' ? colors.danger : colors.text;
  const body = (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSubtle }]}>
      <View style={[styles.icon, { backgroundColor: tone === 'danger' ? colors.dangerBg : colors.background }]}>
        <Icon name={icon} size={18} color={fg} />
      </View>
      <View style={styles.text}>
        <Text style={[typeScale.label, { color: fg, fontFamily: fonts.label }]}>{title}</Text>
        {detail ? <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
      {value ? <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{value}</Text> : null}
      {toggle ? (
        <Switch
          accessibilityLabel={title}
          value={toggle.value}
          disabled={toggle.disabled}
          onValueChange={toggle.onChange}
          trackColor={{ true: colors.teach, false: colors.border }}
          thumbColor="#F5F5EF"
        />
      ) : onPress ? (
        <Icon name="chevron" size={18} color={colors.textSecondary} />
      ) : null}
    </View>
  );
  if (toggle || !onPress) return body;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title} onPress={onPress}>
      {body}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4 },
  card: { borderRadius: radius.card, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: minTouch + 12 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
