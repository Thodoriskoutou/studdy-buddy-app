import { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button, PressableScale } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { fonts, minTouch, radius, type as typeScale, useTheme } from '@/theme';

import { block, report, REPORT_REASONS, type ReportReason } from './safety';

type Person = { uid: string; firstName: string };
type Step = 'menu' | 'block' | 'report' | 'blocked' | 'reported' | null;

type Props = {
  person: Person | null;
  /** Opens at the menu; the profile screen can open straight at block or report. */
  start?: Step;
  onClose: () => void;
  /** Called once the person is blocked or reported-and-blocked, to drop their card. */
  onRemoved: (uid: string) => void;
  onViewProfile?: () => void;
};

/**
 * Block and report (design: "Block / report"). Both are one tap from every
 * card and profile. Blocking is silent; reports go to the moderation queue.
 */
export function SafetySheets({ person, start = 'menu', onClose, onRemoved, onViewProfile }: Props) {
  const { colors } = useTheme();
  const [step, setStep] = useState<Step>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset whenever a new person is passed in.
  const [forUid, setForUid] = useState<string | null>(null);
  if ((person?.uid ?? null) !== forUid) {
    setForUid(person?.uid ?? null);
    setStep(person ? start : null);
    setReason(null);
    setDetails('');
    setAlsoBlock(true);
    setError(null);
  }

  if (!person) return null;
  const name = person.firstName;

  async function doBlock() {
    if (!person) return;
    setBusy(true);
    setError(null);
    try {
      await block(person.uid);
      setStep('blocked');
    } catch {
      setError('Couldn’t block right now. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function doReport() {
    if (!person || !reason) return;
    setBusy(true);
    setError(null);
    try {
      await report(person.uid, reason, details, alsoBlock);
      setStep('reported');
    } catch {
      setError('Couldn’t send the report. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    if (!person) return;
    const removed = step === 'blocked' || (step === 'reported' && alsoBlock);
    onClose();
    if (removed) onRemoved(person.uid);
  }

  const errorView = error ? (
    <Text accessibilityRole="alert" style={[typeScale.caption, { color: colors.danger }]}>
      {error}
    </Text>
  ) : null;

  return (
    <>
      <Sheet visible={step === 'menu'} onClose={onClose}>
        {onViewProfile ? <MenuRow icon="profile" label="View profile" onPress={onViewProfile} /> : null}
        <MenuRow icon="block" label={`Block ${name}`} onPress={() => setStep('block')} />
        <MenuRow icon="flag" label={`Report ${name}`} danger onPress={() => setStep('report')} />
        <MenuRow icon="close" label="Cancel" onPress={onClose} />
      </Sheet>

      <Sheet
        visible={step === 'block'}
        onClose={onClose}
        title={`Block ${name}?`}
        footer={
          <View style={styles.buttons}>
            <Button label={busy ? 'Blocking…' : `Block ${name}`} variant="light" disabled={busy} onPress={doBlock} />
            <Button label="Cancel" variant="outline" onPress={onClose} />
          </View>
        }>
        <Text style={[typeScale.body, { color: colors.onSheetSecondary }]}>
          {name} won’t be able to see your profile or message you, and your chat closes. They aren’t told.
        </Text>
        {errorView}
      </Sheet>

      <Sheet
        visible={step === 'report'}
        onClose={onClose}
        title={`Report ${name}`}
        footer={
          <View style={styles.buttons}>
            <Button
              label={busy ? 'Sending…' : 'Send report'}
              variant="light"
              disabled={!reason || busy}
              onPress={doReport}
            />
          </View>
        }>
        <Text style={[typeScale.bodySmall, { color: colors.onSheetSecondary }]}>
          What’s wrong? {name} won’t know who reported them.
        </Text>
        <View accessibilityRole="radiogroup" style={styles.reasons}>
          {REPORT_REASONS.map((r) => {
            const on = reason === r;
            return (
              <PressableScale
                key={r}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setReason(r)}
                style={[styles.reason, { borderColor: on ? colors.accent : colors.sheetBorder }]}>
                <Text style={[typeScale.label, { color: colors.onSheet, flex: 1 }]}>{r}</Text>
                <View style={[styles.radio, { borderColor: on ? colors.accent : colors.sheetBorder }]}>
                  {on ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
                </View>
              </PressableScale>
            );
          })}
        </View>
        <TextInput
          accessibilityLabel="More details (optional)"
          placeholder="More details (optional)"
          placeholderTextColor={colors.onSheetSecondary}
          value={details}
          onChangeText={setDetails}
          maxLength={1000}
          multiline
          style={[styles.details, { color: colors.onSheet, borderColor: colors.sheetBorder }]}
        />
        <View style={styles.switchRow}>
          <Text style={[typeScale.label, { color: colors.onSheet, flex: 1 }]}>Also block {name}</Text>
          <Switch
            accessibilityLabel={`Also block ${name}`}
            value={alsoBlock}
            onValueChange={setAlsoBlock}
            trackColor={{ true: colors.accent, false: colors.sheetBorder }}
            thumbColor="#F5F5EF"
          />
        </View>
        {errorView}
      </Sheet>

      <Sheet
        visible={step === 'blocked' || step === 'reported'}
        onClose={finish}
        footer={<Button label="Done" variant="light" onPress={finish} />}>
        <View style={styles.done}>
          <View style={[styles.doneIcon, { backgroundColor: colors.teachBg }]}>
            <Icon name="check" size={26} color={colors.teach} />
          </View>
          <Text style={[typeScale.title, { color: colors.onSheet, textAlign: 'center' }]}>
            {step === 'blocked' ? `${name} is blocked` : 'Thanks for telling us'}
          </Text>
          <Text style={[typeScale.bodySmall, { color: colors.onSheetSecondary, textAlign: 'center' }]}>
            {step === 'blocked'
              ? 'You won’t see each other on Study Buddy.'
              : alsoBlock
                ? `We’ll review this. ${name} is blocked, so you won’t see each other again.`
                : 'We’ll review this. If someone is in danger, contact local emergency services.'}
          </Text>
        </View>
      </Sheet>
    </>
  );
}

function MenuRow({ icon, label, danger, onPress }: { icon: IconName; label: string; danger?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const color = danger ? '#F08A98' : colors.onSheet;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.menuRow}>
      <Icon name={icon} size={20} color={color} />
      <Text style={[typeScale.body, { color, fontFamily: fonts.label }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
  reasons: { gap: 8 },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: minTouch + 4,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    borderWidth: 1.5,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  details: { minHeight: 80, borderWidth: 1.5, borderRadius: radius.input, padding: 12, fontFamily: fonts.body, fontSize: 15, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: minTouch },
  done: { alignItems: 'center', gap: 10, paddingVertical: 10 },
  doneIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
