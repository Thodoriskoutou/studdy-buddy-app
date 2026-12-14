import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { haptics } from '@/lib/haptics';
import { callables } from '@/lib/firebase';
import { palette, radius, type as typeScale } from '@/theme';

const fmt = (ms: number) =>
  new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(ms);

/** Profile tab card: "Get Pro" for free accounts, the exam boost for Pro. */
export function ProCard({ pro, boostUntil, now }: { pro: boolean; boostUntil: number; now: number }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [until, setUntil] = useState(boostUntil);
  const active = Math.max(until, boostUntil) > now;

  async function boost() {
    setBusy(true);
    setNote(null);
    try {
      const { data } = await callables.startBoost()({});
      setUntil(data.boostUntil);
      haptics.success();
    } catch (e) {
      const d = (e as { details?: { reason?: string; nextAt?: number } }).details;
      setNote(d?.reason === 'boost-used' && d.nextAt ? `Your next boost is ready ${fmt(d.nextAt)}.` : 'Couldn’t start the boost. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={[typeScale.overline, { color: palette.firedCopper }]}>STUDY BUDDY PRO</Text>
      {pro ? (
        <>
          <View style={styles.row}>
            <Icon name="bolt" size={20} color={palette.firedCopper} />
            <Text style={[typeScale.heading, styles.flex, { color: palette.porcelain }]}>
              {active ? `Boosted until ${fmt(Math.max(until, boostUntil))}` : 'Exam boost'}
            </Text>
          </View>
          <Text style={[typeScale.caption, { color: '#CDD3CB' }]}>
            {active
              ? 'You’re at the top of Discover for people who need your subjects.'
              : 'Go to the top of Discover in your subjects for 24 hours. Once a week.'}
          </Text>
          {!active ? <Button label={busy ? 'Starting…' : 'Boost me for 24 hours'} variant="brand" disabled={busy} onPress={boost} /> : null}
          {note ? <Text style={[typeScale.caption, { color: palette.copperLight }]}>{note}</Text> : null}
        </>
      ) : (
        <>
          <Text style={[typeScale.heading, { color: palette.porcelain }]}>Find your study partner faster</Text>
          <Text style={[typeScale.caption, { color: '#CDD3CB' }]}>
            See everyone who wants to study with you, filter by course and year, and boost yourself before exams.
          </Text>
          <Button label="See Pro plans" variant="brand" onPress={() => router.push('/pro')} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 20, gap: 8, backgroundColor: palette.petroleumInk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
