import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { fonts, minTouch, radius, type as typeScale, useTheme } from '@/theme';

import { MAX_SUBJECTS_EACH } from './data';
import { cleanSubject } from './validate';

export type Side = 'strong' | 'weak';

/** "I can teach" / "I want to learn" box with removable chips and an add field. */
export function SubjectSection({
  side,
  items,
  onRemove,
  onAdd,
}: {
  side: Side;
  items: string[];
  onRemove: (s: string) => void;
  onAdd: (s: string) => void;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const teach = side === 'strong';
  const fg = teach ? colors.teach : colors.learn;
  const bg = teach ? colors.teachBg : colors.learnBg;
  const border = teach ? colors.teachBorder : colors.learnBorder;
  const full = items.length >= MAX_SUBJECTS_EACH;

  function submit() {
    onAdd(text);
    setText('');
  }

  return (
    <View style={[styles.section, { backgroundColor: bg }]}>
      <View style={styles.sectionTitle}>
        <Icon name={teach ? 'teach' : 'learn'} size={18} color={fg} strokeWidth={2.6} />
        <Text accessibilityRole="header" style={[typeScale.heading, { color: fg }]}>
          {teach ? 'I can teach' : 'I want to learn'}
        </Text>
      </View>
      {items.length > 0 ? (
        <View style={styles.chips}>
          {items.map((s) => (
            <Animated.View key={s} entering={FadeIn} exiting={FadeOut} layout={LinearTransition}>
              <Chip label={s} kind={teach ? 'teach' : 'learn'} removable onPress={() => onRemove(s)} />
            </Animated.View>
          ))}
        </View>
      ) : null}
      {!full ? (
        <View style={[styles.addRow, { backgroundColor: colors.surface, borderColor: border }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={teach ? 'Add a subject you can teach' : 'Add a subject you want to learn'}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={teach ? 'Add a subject you can teach' : 'Add a subject you want to learn'}
            returnKeyType="done"
            onSubmitEditing={submit}
            maxLength={60}
            style={[styles.addInput, { color: colors.text }]}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Add subject"
            disabled={!cleanSubject(text)}
            onPress={submit}
            style={styles.addButton}>
            <Icon name="plus" size={20} color={cleanSubject(text) ? fg : colors.textSecondary} />
          </PressableScale>
        </View>
      ) : (
        <Text style={[typeScale.caption, { color: fg }]}>That’s the maximum of {MAX_SUBJECTS_EACH}.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderRadius: 22, padding: 16, gap: 12 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: radius.chip, paddingLeft: 12 },
  addInput: { flex: 1, minHeight: minTouch, fontFamily: fonts.label, fontSize: 14 },
  addButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
});
