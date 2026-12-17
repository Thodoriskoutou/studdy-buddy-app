import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Sheet } from '@/components/Sheet';
import { callables } from '@/lib/backend';
import { fonts, radius, type as typeScale, useTheme } from '@/theme';

const TIMES = ['09:00', '10:00', '12:00', '14:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
const PLACES = ['Library', 'Café', 'On campus', 'Online call'];

function nextDays(n: number): Date[] {
  const out: Date[] = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let i = 0; i < n; i++) out.push(new Date(base.getTime() + i * 86_400_000));
  return out;
}

const dayLabel = (d: Date, i: number) =>
  i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(d);

type Props = {
  visible: boolean;
  matchId: string;
  name: string;
  learns: string[];
  teaches: string[];
  onClose: () => void;
};

/** Propose a study session: day, time, place, and what each of you covers. */
export function SessionSheet({ visible, matchId, name, learns, teaches, onClose }: Props) {
  const { colors } = useTheme();
  const days = nextDays(14);
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('17:00');
  const [place, setPlace] = useState('Library');
  const [learn, setLearn] = useState(learns[0] ?? '');
  const [teach, setTeach] = useState(teaches[0] ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const at = new Date(days[day]);
  const [h, m] = time.split(':').map(Number);
  at.setHours(h, m, 0, 0);
  const past = at.getTime() < days[0].getTime(); // days[0] is now; the server checks too
  // In a one-way match one list is empty; the session then covers only the other subject.
  const ok = !past && place.trim().length > 0;

  async function send() {
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try {
      await callables.proposeSession()({ matchId, at: at.toISOString(), place: place.trim(), learn: learn.trim(), teach: teach.trim() });
      onClose();
    } catch (e) {
      setError((e as Error).message || 'Couldn’t send that. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, children: ReactNode) => (
    <View style={styles.group}>
      <Text style={[typeScale.overline, { color: colors.textSecondary }]}>{label}</Text>
      {children}
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      tone="light"
      title="Propose a study session"
      footer={<Button label={busy ? 'Sending…' : `Send to ${name}`} disabled={!ok || busy} onPress={send} />}>
      {row(
        'DAY',
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {days.map((d, i) => (
            <Chip key={i} label={dayLabel(d, i)} selected={day === i} onPress={() => setDay(i)} />
          ))}
        </ScrollView>,
      )}
      {row(
        'TIME',
        <View style={styles.wrap}>
          {TIMES.map((t) => (
            <Chip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />
          ))}
        </View>,
      )}
      {row(
        'WHERE',
        <>
          <View style={styles.wrap}>
            {PLACES.map((p) => (
              <Chip key={p} label={p} selected={place === p} onPress={() => setPlace(p)} />
            ))}
          </View>
          <TextInput
            accessibilityLabel="Place"
            value={place}
            onChangeText={setPlace}
            maxLength={80}
            placeholder="e.g. Library, floor 2"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />
        </>,
      )}
      {learns.length > 0
        ? row(
            'YOU LEARN',
            <View style={styles.wrap}>
              {learns.map((s) => (
                <Chip key={s} label={s} kind="learn" selected={learn === s} onPress={() => setLearn(s)} />
              ))}
            </View>,
          )
        : null}
      {teaches.length > 0
        ? row(
            'YOU TEACH',
            <View style={styles.wrap}>
              {teaches.map((s) => (
                <Chip key={s} label={s} kind="teach" selected={teach === s} onPress={() => setTeach(s)} />
              ))}
            </View>,
          )
        : null}
      {past ? <Text style={[typeScale.caption, { color: colors.danger }]}>That time has already passed today.</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={[typeScale.caption, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, borderWidth: 1.5, borderRadius: radius.input, paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15 },
});
