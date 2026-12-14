import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { fonts, type as typeScale, useTheme } from '@/theme';

type Props = {
  learn: string;
  teach: string;
  partner: string;
  /** Extra subjects beyond the headline one, e.g. "+ Statistics". */
  learnNote?: string;
  teachNote?: string;
  /** Colour of the surface the ticket sits on, for the perforation notches. */
  groundColor?: string;
};

/**
 * The signature element. Every match, invite and session is a ticket:
 * what you learn on the left, what you teach on the right, a perforation between.
 */
export function SwapTicket({ learn, teach, partner, learnNote, teachNote, groundColor }: Props) {
  const { colors } = useTheme();
  const ground = groundColor ?? colors.background;
  return (
    <View
      accessible
      accessibilityLabel={`You learn ${learn} from ${partner}. You teach ${teach} to ${partner}.`}
      style={styles.ticket}>
      <View style={[styles.half, { backgroundColor: colors.learnBg, alignItems: 'flex-start' }]}>
        <View style={styles.tag}>
          <Icon name="learn" size={14} strokeWidth={2.6} color={colors.learn} />
          <Text style={[typeScale.overline, { color: colors.learn }]}>You learn</Text>
        </View>
        <Text style={[styles.subject, { color: colors.text }]} numberOfLines={1}>
          {learn}
        </Text>
        <Text style={[typeScale.caption, { color: colors.textSecondary }]}>from {partner}</Text>
        {learnNote ? (
          <Text style={[typeScale.overline, { color: colors.learn }]} numberOfLines={1}>
            {learnNote}
          </Text>
        ) : null}
      </View>
      <View style={[styles.perforation, { borderColor: ground }]} />
      <View style={[styles.half, { backgroundColor: colors.teachBg, alignItems: 'flex-end' }]}>
        <View style={styles.tag}>
          <Icon name="teach" size={14} strokeWidth={2.6} color={colors.teach} />
          <Text style={[typeScale.overline, { color: colors.teach }]}>You teach</Text>
        </View>
        <Text style={[styles.subject, { color: colors.text }]} numberOfLines={1}>
          {teach}
        </Text>
        <Text style={[typeScale.caption, { color: colors.textSecondary }]}>to {partner}</Text>
        {teachNote ? (
          <Text style={[typeScale.overline, { color: colors.teach }]} numberOfLines={1}>
            {teachNote}
          </Text>
        ) : null}
      </View>
      <View style={[styles.notch, styles.notchTop, { backgroundColor: ground }]} />
      <View style={[styles.notch, styles.notchBottom, { backgroundColor: ground }]} />
      <View style={[styles.swap, { backgroundColor: colors.sheet }]}>
        <Icon name="swap" size={18} color={colors.onSheet} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: 'row', borderRadius: 20, overflow: 'hidden' },
  half: { flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  subject: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22 },
  perforation: { width: 0, borderLeftWidth: 2, borderStyle: 'dashed' },
  notch: { position: 'absolute', left: '50%', width: 18, height: 18, marginLeft: -9, borderRadius: 9 },
  notchTop: { top: -9 },
  notchBottom: { bottom: -9 },
  swap: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 36,
    height: 36,
    marginLeft: -18,
    marginTop: -18,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
