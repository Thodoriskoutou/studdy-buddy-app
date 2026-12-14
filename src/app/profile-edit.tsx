import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { LEVELS, MAX_SUBJECTS_EACH, SCHOOL_TYPES, TAG_GROUPS } from '@/features/onboarding/data';
import { SubjectSection } from '@/features/onboarding/SubjectSection';
import { cleanFirstName, cleanSubject } from '@/features/onboarding/validate';
import { PhotoManager } from '@/features/profile/PhotoManager';
import { useMyProfile, type MyProfile } from '@/features/profile/useMyProfile';
import { callables } from '@/lib/firebase';
import { gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

const MAX_BIO = 300;

export default function ProfileEdit() {
  const { colors } = useTheme();
  const { profile } = useMyProfile();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <Icon name="back" size={22} color={colors.text} />
        </PressableScale>
        <Text accessibilityRole="header" style={[typeScale.title, { color: colors.text }]}>
          Edit profile
        </Text>
      </View>
      {profile ? <Form initial={profile} photos={profile.photos} /> : null}
    </SafeAreaView>
  );
}

function Form({ initial, photos }: { initial: MyProfile; photos: string[] }) {
  const { colors } = useTheme();
  const [p, setP] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<MyProfile>) => setP((x) => ({ ...x, ...patch }));

  const taken = (s: string) => [...p.strong, ...p.weak].some((x) => x.toLowerCase() === s.toLowerCase());
  function addSubject(side: 'strong' | 'weak', raw: string) {
    const s = cleanSubject(raw);
    if (!s || taken(s) || p[side].length >= MAX_SUBJECTS_EACH) return;
    set({ [side]: [...p[side], s] });
  }
  function toggleTag(t: string) {
    set({ tags: p.tags.includes(t) ? p.tags.filter((x) => x !== t) : [...p.tags, t] });
  }

  const valid =
    cleanFirstName(p.firstName).length > 0 &&
    p.school.trim().length >= 2 &&
    p.programme.trim().length >= 2 &&
    p.strong.length > 0 &&
    p.weak.length > 0 &&
    p.bio.length <= MAX_BIO;

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      await callables.updateProfile()({
        firstName: cleanFirstName(p.firstName),
        schoolType: p.schoolType,
        school: p.school.trim(),
        programme: p.programme.trim(),
        level: p.level,
        strong: p.strong,
        weak: p.weak,
        tags: p.tags,
        bio: p.bio.trim(),
      });
      router.back();
    } catch {
      setError('We couldn’t save your changes. Check your connection and try again.');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="Photos">
          {/* Photo changes save straight away. */}
          <PhotoManager ids={photos} />
        </Section>

        <Section title="About you">
          <TextField label="First name" value={p.firstName} onChangeText={(v) => set({ firstName: v })} maxLength={40} />
          <TextField
            label={`Bio (${p.bio.length}/${MAX_BIO})`}
            value={p.bio}
            onChangeText={(v) => set({ bio: v.slice(0, MAX_BIO) })}
            placeholder="How do you like to study?"
            multiline
            inputStyle={styles.bio}
          />
          <Text style={[typeScale.caption, { color: colors.textSecondary }]}>
            Your age comes from your birthday and can’t be changed.
          </Text>
        </Section>

        <Section title="Where you study">
          <View style={styles.chips}>
            {SCHOOL_TYPES.map((t) => (
              <Chip key={t.id} label={t.name} selected={p.schoolType === t.id} onPress={() => set({ schoolType: t.id })} />
            ))}
          </View>
          <TextField label="School" value={p.school} onChangeText={(v) => set({ school: v })} maxLength={80} />
          <TextField label="Course or programme" value={p.programme} onChangeText={(v) => set({ programme: v })} maxLength={80} />
          <View style={styles.chips}>
            {LEVELS.map((l) => (
              <Chip key={l} label={l} selected={p.level === l} onPress={() => set({ level: l })} />
            ))}
          </View>
        </Section>

        <SubjectSection
          side="strong"
          items={p.strong}
          onRemove={(s) => set({ strong: p.strong.filter((x) => x !== s) })}
          onAdd={(s) => addSubject('strong', s)}
        />
        <SubjectSection
          side="weak"
          items={p.weak}
          onRemove={(s) => set({ weak: p.weak.filter((x) => x !== s) })}
          onAdd={(s) => addSubject('weak', s)}
        />

        {TAG_GROUPS.map((g) => (
          <Section key={g.title} title={g.title}>
            <View style={styles.chips}>
              {g.tags.map((t) => (
                <Chip key={t} label={t} selected={p.tags.includes(t)} onPress={() => toggleTag(t)} />
              ))}
            </View>
          </Section>
        ))}

        {error ? (
          <Text accessibilityRole="alert" style={[typeScale.label, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: colors.background }]}>
        <Button label={saving ? 'Saving…' : 'Save changes'} disabled={!valid || saving} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[typeScale.heading, { color: colors.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6 },
  back: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: gutter, paddingBottom: 40, gap: 24 },
  section: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bio: { minHeight: 96, textAlignVertical: 'top', borderRadius: radius.input },
  footer: { paddingHorizontal: gutter, paddingVertical: 12 },
});
