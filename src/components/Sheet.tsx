import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { gutter, radius, type as typeScale, useTheme } from '@/theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Dark Ink sheet (menus, confirmations) or a light surface (filters). */
  tone?: 'dark' | 'light';
  footer?: ReactNode;
};

/** Bottom sheet with a 32 px top radius. Tapping outside or the system back closes it. */
export function Sheet({ visible, onClose, title, children, tone = 'dark', footer }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bg = tone === 'dark' ? colors.sheet : colors.surface;
  const fg = tone === 'dark' ? colors.onSheet : colors.text;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: bg, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={[styles.grabber, { backgroundColor: tone === 'dark' ? colors.sheetBorder : colors.border }]} />
          {title ? (
            <Text accessibilityRole="header" style={[typeScale.title, styles.title, { color: fg }]}>
              {title}
            </Text>
          ) : null}
          <ScrollView bounces={false} contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(17,24,24,0.45)' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: 10, maxHeight: '88%' },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 14 },
  title: { paddingHorizontal: gutter, marginBottom: 8 },
  body: { paddingHorizontal: gutter, paddingBottom: 8, gap: 12 },
  footer: { paddingHorizontal: gutter, paddingTop: 8 },
});
