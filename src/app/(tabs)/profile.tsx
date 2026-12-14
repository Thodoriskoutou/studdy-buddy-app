import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PressableScale } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { TAB_BAR_SPACE } from '@/components/FloatingTabBar';
import { Icon } from '@/components/Icon';
import { schoolLine } from '@/features/discover/cardStore';
import { MIN_PHOTOS } from '@/features/onboarding/data';
import { ProCard } from '@/features/pro/ProCard';
import { useIsPro } from '@/features/pro/useIsPro';
import { useMyProfile } from '@/features/profile/useMyProfile';
import { usePhotoUrls } from '@/features/profile/usePhotoUrls';
import { gutter, minTouch, radius, type as typeScale, useTheme } from '@/theme';

/** Your own profile, as others see it (design: "Profile"). */
export default function Profile() {
  const { colors } = useTheme();
  const { profile, loading } = useMyProfile();
  const { pro } = useIsPro();
  // Read the clock once per visit, for the boost countdown.
  const [now, setNow] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
    }, []),
  );
  const urls = usePhotoUrls(profile?.photos);
  const main = profile?.photos[0] ? urls[profile.photos[0]] : undefined;

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[typeScale.display, { color: colors.text }]}>
            Profile
          </Text>
          <View style={styles.headerButtons}>
          {profile ? (
            <Button
              label="Edit"
              variant="primary"
              icon={<Icon name="edit" size={18} color={colors.onPrimary} />}
              style={styles.edit}
              onPress={() => router.push('/profile-edit')}
            />
          ) : null}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Settings"
              onPress={() => router.push('/settings')}
              style={[styles.gear, { backgroundColor: colors.surface }]}>
              <Icon name="settings" size={22} color={colors.text} />
            </PressableScale>
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.text} />
        ) : profile ? (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={[styles.photo, { backgroundColor: colors.fill }]}>
                {main ? <Image source={{ uri: main }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                {profile.photos.length === 0 ? (
                  <View style={styles.noPhoto}>
                    <Icon name="camera" size={28} color={colors.textSecondary} />
                    <Text style={[typeScale.label, { color: colors.textSecondary }]}>No photos yet</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.body}>
                <Text style={[typeScale.title, { color: colors.text }]}>
                  {profile.firstName}, {profile.age}
                </Text>
                <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>{schoolLine(profile)}</Text>
                <Text style={[typeScale.caption, { color: colors.textSecondary }]}>{profile.school}</Text>
                {profile.bio ? (
                  <Text style={[typeScale.body, { color: colors.text, fontStyle: 'italic' }]}>“{profile.bio}”</Text>
                ) : (
                  <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>
                    Add a short bio so people know how you like to study.
                  </Text>
                )}
              </View>
            </View>

            {profile.photos.length < MIN_PHOTOS ? (
              <View style={[styles.warn, { backgroundColor: colors.learnBg }]}>
                <Icon name="alert" size={18} color={colors.learn} />
                <Text style={[typeScale.caption, { color: colors.text, flex: 1 }]}>
                  {profile.photos.length === 0
                    ? 'You won’t appear in Discover until you add a photo.'
                    : 'Add one more photo so people can recognise you at the library.'}
                </Text>
              </View>
            ) : null}

            <ListCard title="I can teach" tone="teach" items={profile.strong} />
            <ListCard title="I want to learn" tone="learn" items={profile.weak} />
            {profile.tags.length > 0 ? <ListCard title="Tags" items={profile.tags} /> : null}

            {profile.paused ? (
              <View style={[styles.warn, { backgroundColor: colors.learnBg }]}>
                <Icon name="pause" size={18} color={colors.learn} />
                <Text style={[typeScale.caption, { color: colors.text, flex: 1 }]}>
                  Your profile is paused, so you don’t appear in Discover. Turn it back on in Settings.
                </Text>
              </View>
            ) : null}

            <ProCard pro={pro} boostUntil={profile.boostUntil} now={now} />
          </>
        ) : (
          <Text style={[typeScale.bodySmall, { color: colors.textSecondary }]}>We couldn’t load your profile.</Text>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

function ListCard({ title, items, tone }: { title: string; items: string[]; tone?: 'teach' | 'learn' }) {
  const { colors } = useTheme();
  const bg = tone === 'teach' ? colors.teachBg : tone === 'learn' ? colors.learnBg : colors.surface;
  const fg = tone === 'teach' ? colors.teach : tone === 'learn' ? colors.learn : colors.text;
  return (
    <View style={[styles.box, { backgroundColor: bg }]}>
      <View style={styles.boxTitle}>
        {tone ? <Icon name={tone} size={16} strokeWidth={2.6} color={fg} /> : null}
        <Text style={[typeScale.heading, { color: fg }]}>{title}</Text>
      </View>
      <View style={styles.chips}>
        {items.map((s) => (
          <Chip key={s} label={s} kind={tone ?? 'default'} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: TAB_BAR_SPACE + 8, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gear: { width: minTouch, height: minTouch, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  edit: { minHeight: 44, paddingHorizontal: 16 },
  card: { borderRadius: radius.card, overflow: 'hidden' },
  photo: { height: 300 },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  body: { padding: 18, gap: 6 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.input },
  box: { borderRadius: radius.card, padding: 18, gap: 12 },
  boxTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pro: { borderRadius: radius.card, padding: 20, gap: 6 },
});
