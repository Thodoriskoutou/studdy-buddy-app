import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { useIsPro } from '@/features/pro/useIsPro';
import { haptics } from '@/lib/haptics';
import { buy, loadPlans, purchasesAvailable, restore, type Plan } from '@/lib/purchases';
import { fonts, gutter, minTouch, palette, radius, type as typeScale } from '@/theme';

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'requests', title: 'See who wants to study with you', text: 'Every request, with name and photo' },
  { icon: 'filters', title: 'Filter by course and school', text: 'Your exact course, school type and year' },
  { icon: 'bolt', title: 'Exam boost', text: 'Top of Discover in your subjects for 24 hours' },
  { icon: 'plus', title: 'Unlimited study requests', text: 'Free accounts get 15 a day' },
  { icon: 'undo', title: 'Undo a skip', text: 'Bring back someone you passed by mistake' },
];

const MANAGE_URL =
  Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';

/** Study Buddy Pro paywall (design: "Pro"). Always dark. */
export default function Pro() {
  const { pro, expiresAt, loading } = useIsPro();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [selected, setSelected] = useState('semester');
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const available = purchasesAvailable();

  useEffect(() => {
    if (!available) return;
    let alive = true;
    loadPlans()
      .then((p) => {
        if (!alive) return;
        setPlans(p);
        if (p.length && !p.some((x) => x.id === 'semester')) setSelected(p[0].id);
      })
      .catch(() => alive && setPlans([]));
    return () => {
      alive = false;
    };
  }, [available]);

  const plan = plans?.find((p) => p.id === selected) ?? null;

  async function onBuy() {
    if (!plan) return;
    setBusy('buy');
    setNote(null);
    try {
      const r = await buy(plan);
      if (r === 'pro') {
        haptics.success();
        router.back();
      } else if (r === 'pending') {
        setNote('Thanks! Your purchase is being confirmed. Pro switches on in a minute.');
      }
    } catch {
      setNote('The purchase didn’t go through. You haven’t been charged.');
    } finally {
      setBusy(null);
    }
  }

  async function onRestore() {
    setBusy('restore');
    setNote(null);
    try {
      const r = await restore();
      setNote(r === 'pro' ? 'Pro is back on.' : 'We didn’t find an active Pro purchase on this account.');
    } catch {
      setNote('Couldn’t restore purchases. Try again in a minute.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <Logo size={30} onDark />
          <View style={styles.proBadge}>
            <Text style={[typeScale.overline, { color: palette.petroleumInk }]}>PRO</Text>
          </View>
        </View>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Icon name="close" size={20} color={palette.porcelain} />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[typeScale.display, styles.title]}>
          Find your study partner <Text style={{ color: palette.firedCopper }}>faster</Text>
        </Text>

        <View style={styles.benefits}>
          {BENEFITS.map((b) => (
            <View key={b.title} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <Icon name={b.icon} size={20} color={palette.firedCopper} />
              </View>
              <View style={styles.flex}>
                <Text style={[typeScale.label, { color: palette.porcelain, fontFamily: fonts.label }]}>{b.title}</Text>
                <Text style={[typeScale.caption, { color: '#CDD3CB' }]}>{b.text}</Text>
              </View>
            </View>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={palette.porcelain} />
        ) : pro ? (
          <View style={styles.have}>
            <Icon name="check" size={22} color={palette.firedCopper} />
            <Text style={[typeScale.heading, { color: palette.porcelain }]}>You have Pro</Text>
            <Text style={[typeScale.caption, styles.center, { color: '#CDD3CB' }]}>
              {expiresAt
                ? `Renews or ends on ${new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }).format(expiresAt)}.`
                : 'Thanks for supporting Study Buddy.'}
            </Text>
            <Button label="Manage subscription" variant="outline" onPress={() => WebBrowser.openBrowserAsync(MANAGE_URL)} />
          </View>
        ) : !available ? (
          <Text style={[typeScale.bodySmall, styles.center, { color: '#CDD3CB' }]}>Pro isn’t available in this version of the app yet.</Text>
        ) : plans === null ? (
          <ActivityIndicator color={palette.porcelain} />
        ) : plans.length === 0 ? (
          <Text style={[typeScale.bodySmall, styles.center, { color: '#CDD3CB' }]}>
            Couldn’t load the plans. Check your connection and try again.
          </Text>
        ) : (
          <View accessibilityRole="radiogroup" style={styles.plans}>
            {plans.map((p) => {
              const on = p.id === selected;
              return (
                <PressableScale
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${p.name}, ${p.price}, ${p.per}`}
                  onPress={() => setSelected(p.id)}
                  style={[
                    styles.plan,
                    { backgroundColor: on ? palette.porcelain : palette.inkRaised, borderColor: on ? palette.firedCopper : '#364646' },
                  ]}
                >
                  {p.best ? (
                    <View style={styles.best}>
                      <Text style={[typeScale.overline, { color: palette.porcelain }]}>Best value</Text>
                    </View>
                  ) : null}
                  <Text style={[typeScale.label, { color: on ? palette.petroleumInk : palette.porcelain }]}>{p.name}</Text>
                  <Text style={[typeScale.title, { color: on ? palette.petroleumInk : palette.porcelain }]}>{p.price}</Text>
                  <Text style={[typeScale.caption, styles.center, { color: on ? '#526361' : '#CDD3CB' }]}>{p.per}</Text>
                </PressableScale>
              );
            })}
          </View>
        )}

        {note ? <Text style={[typeScale.caption, styles.center, { color: palette.copperLight }]}>{note}</Text> : null}
      </ScrollView>

      {!pro && available && plan ? (
        <View style={styles.footer}>
          <Button
            label={busy === 'buy' ? 'One moment…' : `Get Pro · ${plan.price}${plan.id === 'month' ? ' a month' : ''}`}
            variant="brand"
            disabled={busy !== null}
            onPress={onBuy}
          />
          <Text style={[typeScale.caption, styles.center, { color: '#CDD3CB' }]}>
            Matching and chat stay free for everyone. Cancel any time in your app store settings.
          </Text>
          <PressableScale accessibilityRole="button" onPress={onRestore} disabled={busy !== null} style={styles.restore}>
            <Text style={[typeScale.label, { color: palette.copperLight }]}>
              {busy === 'restore' ? 'Restoring…' : 'Restore purchases'}
            </Text>
          </PressableScale>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.petroleumInk },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter, paddingTop: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  proBadge: { backgroundColor: palette.firedCopper, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  close: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: gutter, paddingTop: 12, paddingBottom: 24, gap: 22 },
  title: { color: palette.porcelain },
  benefits: { gap: 14 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: palette.inkRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plans: { flexDirection: 'row', gap: 10, paddingTop: 10 },
  plan: { flex: 1, borderRadius: radius.input, borderWidth: 2, paddingVertical: 16, paddingHorizontal: 8, alignItems: 'center', gap: 4 },
  best: {
    position: 'absolute',
    top: -11,
    backgroundColor: palette.burntEnamel,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  have: { alignItems: 'center', gap: 10, padding: 20, borderRadius: radius.card, backgroundColor: palette.inkRaised },
  footer: { paddingHorizontal: gutter, paddingBottom: 8, gap: 10 },
  restore: { alignSelf: 'center', minHeight: minTouch, justifyContent: 'center', paddingHorizontal: 12 },
});
