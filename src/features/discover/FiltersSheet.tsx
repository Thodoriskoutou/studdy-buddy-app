import Slider from '@react-native-community/slider';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Button, PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { SCHOOL_TYPES } from '@/features/onboarding/data';
import type { Filters } from '@/lib/firebase';
import { fonts, radius, type as typeScale, useTheme } from '@/theme';

import { DEFAULT_FILTERS } from './filters';

type Props = {
  visible: boolean;
  initial: Filters;
  hasLocation: boolean;
  onClose: () => void;
  onApply: (f: Filters) => void;
  onShareLocation: () => void;
};

/**
 * Filters (design: "Filters"): distance 1–50 km, online partners, school type.
 * The course / school / year filter is Pro and arrives with phase 5.
 */
export function FiltersSheet({ visible, initial, hasLocation, onClose, onApply, onShareLocation }: Props) {
  const { colors } = useTheme();
  const [f, setF] = useState<Filters>(initial);
  const km = f.maxKm ?? 50;

  // Start from the current filters every time the sheet opens.
  const [lastOpen, setLastOpen] = useState(visible);
  if (visible !== lastOpen) {
    setLastOpen(visible);
    if (visible) setF(initial);
  }

  function toggleType(id: string) {
    setF((p) => ({
      ...p,
      schoolTypes: p.schoolTypes.includes(id) ? p.schoolTypes.filter((t) => t !== id) : [...p.schoolTypes, id],
    }));
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      tone="light"
      title="Filters"
      footer={
        <View style={styles.footer}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Reset filters"
            onPress={() => setF(DEFAULT_FILTERS)}
            style={[styles.reset, { borderColor: colors.border }]}>
            <Text style={[typeScale.button, { color: colors.text }]}>Reset</Text>
          </PressableScale>
          <Button label="Show students" style={styles.apply} onPress={() => onApply(f)} />
        </View>
      }>
      <View style={styles.section}>
        <View style={styles.row}>
          <Text style={[typeScale.heading, { color: colors.text }]}>Distance</Text>
          <Text style={[typeScale.label, { color: colors.textSecondary }]}>
            {f.maxKm === null ? 'Any distance' : `Within ${km} km`}
          </Text>
        </View>
        {hasLocation ? (
          <Slider
            accessibilityLabel="Maximum distance in kilometres"
            minimumValue={1}
            maximumValue={50}
            step={1}
            value={km}
            onValueChange={(v) => setF((p) => ({ ...p, maxKm: Math.round(v) }))}
            minimumTrackTintColor={colors.accent}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.text}
            style={styles.slider}
          />
        ) : (
          <Button label="Use my rough location" variant="primary" onPress={onShareLocation} icon={<Icon name="pin" size={18} color={colors.onPrimary} />} />
        )}
        <View style={[styles.note, { backgroundColor: colors.background }]}>
          <Icon name="shield" size={18} color={colors.teach} />
          <Text style={[typeScale.caption, { color: colors.textSecondary, flex: 1 }]}>
            Others only see a rough distance, like “2 km away”. Never your exact location.
          </Text>
        </View>
      </View>

      <View style={[styles.switchRow, { borderColor: colors.borderSubtle }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typeScale.label, { color: colors.text, fontFamily: fonts.label }]}>Include online study partners</Text>
          <Text style={[typeScale.caption, { color: colors.textSecondary }]}>People happy to study over a call, from anywhere</Text>
        </View>
        <Switch
          accessibilityLabel="Include online study partners"
          value={f.includeOnline}
          onValueChange={(v) => setF((p) => ({ ...p, includeOnline: v }))}
          trackColor={{ true: colors.teach, false: colors.border }}
          thumbColor="#F5F5EF"
        />
      </View>

      <View style={styles.section}>
        <Text style={[typeScale.heading, { color: colors.text }]}>School type</Text>
        <View style={styles.chips}>
          {SCHOOL_TYPES.map((t) => (
            <Chip key={t.id} label={t.name} selected={f.schoolTypes.includes(t.id)} onPress={() => toggleType(t.id)} />
          ))}
        </View>
      </View>

      <View style={[styles.pro, { backgroundColor: colors.background }]}>
        <Icon name="lock" size={18} color={colors.textSecondary} />
        <View style={{ flex: 1 }}>
          <Text style={[typeScale.label, { color: colors.text }]}>Course, school and year</Text>
          <Text style={[typeScale.caption, { color: colors.textSecondary }]}>Part of Study Buddy Pro, coming soon</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: colors.sheet }]}>
          <Text style={[typeScale.overline, { color: colors.accent }]}>PRO</Text>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  slider: { height: 44 },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: radius.input, alignItems: 'center' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    minHeight: 64,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pro: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.input },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  footer: { flexDirection: 'row', gap: 10 },
  reset: { minHeight: 56, paddingHorizontal: 20, borderRadius: radius.button, borderWidth: 1.5, justifyContent: 'center' },
  apply: { flex: 1 },
});
